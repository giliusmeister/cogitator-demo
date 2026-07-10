import { OpenAiCompatibleProvider, parseProviderRetryInteger } from "./openAiCompatibleProvider";

export class DeepSeekProvider extends OpenAiCompatibleProvider {
  constructor() {
    super({
      provider: "deepseek",
      providerLabel: "DeepSeek",
      apiKey: import.meta.env.VITE_DEEPSEEK_API_KEY,
      baseUrl: import.meta.env.VITE_DEEPSEEK_BASE_URL ?? "https://api.deepseek.com",
      maxRetries: parseProviderRetryInteger(import.meta.env.VITE_DEEPSEEK_MAX_RETRIES, 3),
      retryDelayMs: parseProviderRetryInteger(import.meta.env.VITE_DEEPSEEK_RETRY_DELAY_MS, 1500),
    });
  }
}
