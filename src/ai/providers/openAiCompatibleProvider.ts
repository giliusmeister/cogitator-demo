import type { AiChatParams, AiProvider, AppAiProvider } from "../models";

interface ChatMessagePayload {
  role: "system" | "user";
  content: string;
}

interface OpenAiCompatibleResponse {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
}

export interface AiProviderRetryStatusDetail {
  provider: AppAiProvider;
  attempt: number;
  maxRetries: number;
  waitMs: number;
  phase: "retrying" | "idle";
}

export const aiProviderRetryStatusEvent = "ai-provider-retry-status";

interface OpenAiCompatibleProviderConfig {
  provider: AppAiProvider;
  providerLabel: string;
  apiKey?: string;
  baseUrl: string;
  maxRetries: number;
  retryDelayMs: number;
}

function parsePositiveInteger(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback;
}

function parseRetryAfterMs(headerValue: string | null): number | undefined {
  if (!headerValue) {
    return undefined;
  }

  const seconds = Number(headerValue);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return seconds * 1000;
  }

  const retryDate = Date.parse(headerValue);
  if (Number.isNaN(retryDate)) {
    return undefined;
  }

  return Math.max(retryDate - Date.now(), 0);
}

function wait(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function emitRetryStatus(detail: AiProviderRetryStatusDetail) {
  window.dispatchEvent(new CustomEvent(aiProviderRetryStatusEvent, { detail }));
}

export function parseProviderRetryInteger(value: string | undefined, fallback: number) {
  return parsePositiveInteger(value, fallback);
}

export class OpenAiCompatibleProvider implements AiProvider {
  name: AppAiProvider;

  constructor(private readonly config: OpenAiCompatibleProviderConfig) {
    this.name = config.provider;
  }

  async chat<TInput, TOutput>(params: AiChatParams<TInput>): Promise<TOutput> {
    const { apiKey, baseUrl, maxRetries, retryDelayMs, provider, providerLabel } = this.config;

    if (!apiKey) {
      throw new Error(`Missing ${providerLabel} API key`);
    }

    const messages: ChatMessagePayload[] = [
      { role: "system", content: params.systemPrompt },
      {
        role: "user",
        content: `${params.userPrompt}\n\nINPUT:\n${JSON.stringify(params.input, null, 2)}`,
      },
    ];

    let lastError: Error | undefined;

    try {
      for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
        const response = await fetch(`${baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: params.model,
            temperature: params.temperature ?? 0.2,
            messages,
            response_format:
              params.responseFormat === "json" ? { type: "json_object" } : undefined,
          }),
        });

        if (response.ok) {
          emitRetryStatus({ provider, attempt: 0, maxRetries, waitMs: 0, phase: "idle" });
          const data = (await response.json()) as OpenAiCompatibleResponse;
          const content = data.choices?.[0]?.message?.content;

          if (!content) {
            throw new Error(`${providerLabel} returned empty content`);
          }

          if (params.responseFormat === "json") {
            return JSON.parse(content) as TOutput;
          }

          return content as TOutput;
        }

        const text = await response.text();
        lastError = new Error(`${providerLabel} error ${response.status}: ${text}`);

        if (response.status !== 429 || attempt >= maxRetries) {
          emitRetryStatus({ provider, attempt: 0, maxRetries, waitMs: 0, phase: "idle" });
          throw lastError;
        }

        const retryAfterMs = parseRetryAfterMs(response.headers.get("retry-after"));
        const backoffMs = retryAfterMs ?? retryDelayMs * (attempt + 1);
        emitRetryStatus({
          provider,
          attempt: attempt + 1,
          maxRetries,
          waitMs: backoffMs,
          phase: "retrying",
        });
        await wait(backoffMs);
      }
    } finally {
      emitRetryStatus({ provider, attempt: 0, maxRetries, waitMs: 0, phase: "idle" });
    }

    throw lastError ?? new Error(`${providerLabel} request failed`);
  }
}
