import cors from "cors";
import express from "express";
import { getAuth } from "firebase-admin/auth";
import helmet from "helmet";
import rateLimit from "express-rate-limit";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const morgan: (format: string) => express.RequestHandler = require("morgan");

type ResponseFormat = "json" | "text";

const ALLOWED_PROVIDERS = ["deepseek", "openrouter"] as const;
const ALLOWED_FORMATS = ["text", "json"] as const;

class AiProxyHttpError extends Error {
  statusCode: number;
  retryAfter: string | null;

  constructor(message: string, statusCode: number, retryAfter: string | null = null) {
    super(message);
    this.name = "AiProxyHttpError";
    this.statusCode = statusCode;
    this.retryAfter = retryAfter;
  }
}

export function normalizeBaseUrl(value: string | undefined, fallback: string) {
  return (value?.trim() || fallback).replace(/\/+$/u, "");
}

function parsePositiveInteger(value: string | undefined, fallback: number) {
  const parsed = Number.parseInt(value ?? "", 10);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return fallback;
  }

  return parsed;
}

function getHeaderValue(headers: { get?: (name: string) => string | null } | undefined, name: string) {
  if (!headers?.get) {
    return null;
  }

  return headers.get(name);
}

function parseRetryAfterMs(value: string | null) {
  if (!value) {
    return null;
  }

  const seconds = Number(value);
  if (Number.isFinite(seconds)) {
    return Math.max(0, seconds * 1000);
  }

  const retryDate = Date.parse(value);
  if (Number.isNaN(retryDate)) {
    return null;
  }

  return Math.max(retryDate - Date.now(), 0);
}

function sleep(ms: number) {
  return new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });
}

export interface AppOptions {
  testMode?: boolean;
}

export function createApp(firebaseAdminReady: boolean, options?: AppOptions) {
  const testMode = options?.testMode ?? false;

  if (!firebaseAdminReady && !testMode) {
    throw new Error(
      "Firebase Admin is required in production. " +
      "Set FIREBASE_SERVICE_ACCOUNT_PATH or FIREBASE_SERVICE_ACCOUNT_JSON.",
    );
  }

  const app = express();

  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(cors({
    origin: process.env.CORS_ORIGIN || "https://cogitator.parshikoff.com",
    credentials: true,
  }));
  app.use(express.json({ limit: "256kb" }));
  app.use(morgan("dev"));

  const verifyFirebaseToken = async (
    req: express.Request,
    res: express.Response,
    next: express.NextFunction,
  ) => {
    if (testMode) {
      next();
      return;
    }

    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith("Bearer ")) {
      res.status(401).json({ error: "No token" });
      return;
    }

    try {
      const token = authHeader.slice("Bearer ".length);
      const decoded = await getAuth().verifyIdToken(token);
      (req as express.Request & { user?: unknown }).user = decoded;
      next();
    } catch {
      res.status(401).json({ error: "Invalid token" });
    }
  };

  const userRateLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 10,
    keyGenerator: (req) => {
      const user = (req as express.Request & { user?: { uid?: string } }).user;
      if (user?.uid) {
        return `user:${user.uid}`;
      }
      const ip = req.ip || req.socket.remoteAddress || "unknown";
      return `ip:${ip.replace(/^::ffff:/u, "")}`;
    },
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Rate limit exceeded. Try again later." },
    validate: false,
  });

  app.get("/health", (_req, res) => {
    res.json({ status: "ok", time: new Date().toISOString() });
  });

  app.post("/api/ai/chat", verifyFirebaseToken, userRateLimiter, async (req, res) => {
    try {
      const {
        provider = "deepseek",
        model = "deepseek-v4-flash",
        systemPrompt = "",
        userPrompt = "",
        input,
        responseFormat = "text",
        temperature = 0.2,
      } = req.body as {
        provider?: string;
        model?: string;
        systemPrompt?: string;
        userPrompt?: string;
        input?: unknown;
        responseFormat?: string;
        temperature?: number;
      };

      // --- Input validation ---

      if (!ALLOWED_PROVIDERS.includes(provider as typeof ALLOWED_PROVIDERS[number])) {
        res.status(400).json({ error: "Invalid provider" });
        return;
      }

      const allowedModels = (process.env.AI_ALLOWED_MODELS || "")
        .split(",")
        .map((m) => m.trim())
        .filter(Boolean);
      if (allowedModels.length > 0 && !allowedModels.includes(model)) {
        res.status(400).json({ error: "Model not allowed" });
        return;
      }

      if (!ALLOWED_FORMATS.includes(responseFormat as typeof ALLOWED_FORMATS[number])) {
        res.status(400).json({ error: "Invalid response format" });
        return;
      }

      const safeTemperature = Math.min(2, Math.max(0, Number(temperature) || 0.2));

      const safeSystemPrompt = String(systemPrompt).slice(0, 8000);
      const safeUserPrompt = String(userPrompt).slice(0, 16000);

      // --- Upstream request ---

      let apiUrl: string;
      let headers: Record<string, string>;
      const maxRetries = parsePositiveInteger(process.env.AI_PROXY_MAX_RETRIES, 2);
      const retryDelayMs = parsePositiveInteger(process.env.AI_PROXY_RETRY_DELAY_MS, 1500);

      if (provider === "openrouter") {
        apiUrl = `${normalizeBaseUrl(process.env.OPENROUTER_BASE_URL, "https://openrouter.ai/api/v1")}/chat/completions`;
        headers = {
          Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
          "HTTP-Referer": "https://cogitator.local",
          "X-Title": "Cogitator",
        };
      } else {
        apiUrl = `${normalizeBaseUrl(process.env.DEEPSEEK_BASE_URL, "https://api.deepseek.com")}/chat/completions`;
        headers = {
          Authorization: `Bearer ${process.env.DEEPSEEK_API_KEY}`,
        };
      }

      const requestBody = JSON.stringify({
        model,
        temperature: safeTemperature,
        messages: [
          { role: "system", content: safeSystemPrompt },
          {
            role: "user",
            content: `${safeUserPrompt}\n\nINPUT:\n${JSON.stringify(input, null, 2)}`,
          },
        ],
        response_format: responseFormat === "json" ? { type: "json_object" } : undefined,
      });

      let response: Response | null = null;

      for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
        response = await fetch(apiUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...headers,
          },
          body: requestBody,
        });

        if (response.ok) {
          break;
        }

        if (response.status !== 429 || attempt >= maxRetries) {
          break;
        }

        const retryAfterMs = parseRetryAfterMs(getHeaderValue(response.headers, "retry-after"));
        const backoffMs = retryAfterMs ?? retryDelayMs * (attempt + 1);
        await sleep(backoffMs);
      }

      if (!response) {
        throw new Error("AI proxy received no response");
      }

      if (!response.ok) {
        throw new AiProxyHttpError(
          `AI error: ${response.status} ${await response.text()}`,
          response.status,
          getHeaderValue(response.headers, "retry-after"),
        );
      }

      const data = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = data.choices?.[0]?.message?.content;
      if (!content) {
        throw new Error("AI returned empty content");
      }

      res.json({
        success: true,
        data: responseFormat === "json" ? JSON.parse(content) : content,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown AI proxy error";
      console.error("AI Proxy Error:", message);
      if (error instanceof AiProxyHttpError) {
        if (error.retryAfter) {
          res.setHeader("Retry-After", error.retryAfter);
        }
        res.status(error.statusCode).json({ success: false, error: message });
        return;
      }

      res.status(500).json({ success: false, error: message });
    }
  });

  return app;
}
