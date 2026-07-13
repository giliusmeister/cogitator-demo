export type ResponseFormat = "json" | "text";

export interface AiChatParams<TInput> {
  model: string;
  systemPrompt: string;
  userPrompt: string;
  temperature?: number;
  responseFormat?: ResponseFormat;
  input: TInput;
}

export interface AiProvider {
  name: string;
  chat<TInput, TOutput>(params: AiChatParams<TInput>): Promise<TOutput>;
}

export type AppAiProvider = "mock" | "openrouter" | "deepseek";
export type AiTransportMode = "local" | "server";
