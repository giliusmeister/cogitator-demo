/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_AI_PROVIDER?: "mock" | "openrouter" | "deepseek";
  readonly VITE_AI_TRANSPORT?: "local" | "server";
  readonly VITE_AI_API_BASE_URL?: string;
  readonly VITE_AI_SERVER_MAX_RETRIES?: string;
  readonly VITE_AI_SERVER_RETRY_DELAY_MS?: string;
  readonly VITE_DEFAULT_UI_LANGUAGE?: "ru" | "en";
  readonly VITE_OPENROUTER_API_KEY?: string;
  readonly VITE_OPENROUTER_BASE_URL?: string;
  readonly VITE_OPENROUTER_DEFAULT_MODEL?: string;
  readonly VITE_OPENROUTER_SUMMARY_MODEL?: string;
  readonly VITE_OPENROUTER_EXTRACTION_MODEL?: string;
  readonly VITE_OPENROUTER_MAX_RETRIES?: string;
  readonly VITE_OPENROUTER_RETRY_DELAY_MS?: string;
  readonly VITE_DEEPSEEK_API_KEY?: string;
  readonly VITE_DEEPSEEK_BASE_URL?: string;
  readonly VITE_DEEPSEEK_DEFAULT_MODEL?: string;
  readonly VITE_DEEPSEEK_SUMMARY_MODEL?: string;
  readonly VITE_DEEPSEEK_EXTRACTION_MODEL?: string;
  readonly VITE_DEEPSEEK_MAX_RETRIES?: string;
  readonly VITE_DEEPSEEK_RETRY_DELAY_MS?: string;
  readonly VITE_FIREBASE_API_KEY?: string;
  readonly VITE_FIREBASE_AUTH_DOMAIN?: string;
  readonly VITE_FIREBASE_PROJECT_ID?: string;
  readonly VITE_FIREBASE_STORAGE_BUCKET?: string;
  readonly VITE_FIREBASE_MESSAGING_SENDER_ID?: string;
  readonly VITE_FIREBASE_APP_ID?: string;
  readonly VITE_FIREBASE_MEASUREMENT_ID?: string;
  readonly VITE_FIREBASE_AUTO_LONG_POLLING?: string;
  readonly VITE_FIREBASE_FORCE_LONG_POLLING?: string;
  readonly VITE_FIREBASE_USE_FETCH_STREAMS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
