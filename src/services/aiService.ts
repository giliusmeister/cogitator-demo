import type { AiChatParams, AiTransportMode, AppAiProvider, ResponseFormat } from "../ai/models";
import {
  aiProviderRetryStatusEvent,
  parseProviderRetryInteger,
  type AiProviderRetryStatusDetail,
} from "../ai/providers/openAiCompatibleProvider";

const isDev = import.meta.env.DEV;

function normalizeBaseUrl(value: string | undefined) {
  return value?.trim().replace(/\/+$/u, "");
}

const configuredBaseUrl = normalizeBaseUrl(import.meta.env.VITE_AI_API_BASE_URL);
const AI_BASE_URL = configuredBaseUrl ?? (isDev ? "" : window.location.origin);
const SERVER_MAX_RETRIES = parseProviderRetryInteger(import.meta.env.VITE_AI_SERVER_MAX_RETRIES, 2);
const SERVER_RETRY_DELAY_MS = parseProviderRetryInteger(
  import.meta.env.VITE_AI_SERVER_RETRY_DELAY_MS,
  1500,
);

export function getDefaultAiTransportMode(): AiTransportMode {
  return import.meta.env.VITE_AI_TRANSPORT === "server" ? "server" : "local";
}

function buildAiEndpointUrl() {
  return AI_BASE_URL ? `${AI_BASE_URL}/api/ai/chat` : "/api/ai/chat";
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

interface ServerAiChatPayload<TInput> {
  provider: AppAiProvider;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
  responseFormat?: ResponseFormat;
  input: TInput;
}

export const aiService = {
  async chat<TInput, TOutput>(
    params: AiChatParams<TInput> & {
      provider: AppAiProvider;
      idToken?: string;
    },
  ): Promise<TOutput> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };

    if (params.idToken) {
      headers.Authorization = `Bearer ${params.idToken}`;
    }

    const payload: ServerAiChatPayload<TInput> = {
      provider: params.provider,
      model: params.model,
      systemPrompt: params.systemPrompt,
      userPrompt: params.userPrompt,
      temperature: params.temperature,
      responseFormat: params.responseFormat,
      input: params.input,
    };

    try {
      for (let attempt = 0; attempt <= SERVER_MAX_RETRIES; attempt += 1) {
        const response = await fetch(buildAiEndpointUrl(), {
          method: "POST",
          headers,
          body: JSON.stringify(payload),
        });

        if (response.ok) {
          emitRetryStatus({
            provider: params.provider,
            attempt: 0,
            maxRetries: SERVER_MAX_RETRIES,
            waitMs: 0,
            phase: "idle",
          });
          const result = (await response.json()) as { data?: TOutput; error?: string };
          if (result.error) {
            throw new Error(result.error);
          }

          return result.data as TOutput;
        }

        const errorText = await response.text().catch(() => "No error body");
        if (response.status !== 429 || attempt >= SERVER_MAX_RETRIES) {
          emitRetryStatus({
            provider: params.provider,
            attempt: 0,
            maxRetries: SERVER_MAX_RETRIES,
            waitMs: 0,
            phase: "idle",
          });
          throw new Error(`AI request failed (${response.status}): ${errorText}`);
        }

        const retryAfterMs = parseRetryAfterMs(response.headers.get("retry-after"));
        const backoffMs = retryAfterMs ?? SERVER_RETRY_DELAY_MS * (attempt + 1);
        emitRetryStatus({
          provider: params.provider,
          attempt: attempt + 1,
          maxRetries: SERVER_MAX_RETRIES,
          waitMs: backoffMs,
          phase: "retrying",
        });
        await wait(backoffMs);
      }
    } finally {
      emitRetryStatus({
        provider: params.provider,
        attempt: 0,
        maxRetries: SERVER_MAX_RETRIES,
        waitMs: 0,
        phase: "idle",
      });
    }

    throw new Error("AI request failed");
  },
};
