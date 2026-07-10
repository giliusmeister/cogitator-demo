import { OpenAiCompatibleProvider, parseProviderRetryInteger } from "./openAiCompatibleProvider";

export class OpenRouterProvider extends OpenAiCompatibleProvider {
  constructor() {
    super({
      provider: "openrouter",
      providerLabel: "OpenRouter",
      apiKey: import.meta.env.VITE_OPENROUTER_API_KEY,
      baseUrl: import.meta.env.VITE_OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1",
      maxRetries: parseProviderRetryInteger(import.meta.env.VITE_OPENROUTER_MAX_RETRIES, 3),
      retryDelayMs: parseProviderRetryInteger(import.meta.env.VITE_OPENROUTER_RETRY_DELAY_MS, 1500),
    });
  }
}
