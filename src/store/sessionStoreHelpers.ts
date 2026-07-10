import { orderedStages } from "../cbt/stages";
import type { ChatMessage, SessionContext } from "../cbt/sessionContext";
import type { UiLanguage } from "../i18n/ui";

function nowIso() {
  return new Date().toISOString();
}

function createUuidFallback() {
  const cryptoObject = globalThis.crypto as Crypto | undefined;

  if (cryptoObject?.randomUUID) {
    return cryptoObject.randomUUID();
  }

  if (cryptoObject?.getRandomValues) {
    const bytes = cryptoObject.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }

  return `fallback-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function createSessionId() {
  return createUuidFallback();
}

export function createMessage(
  role: ChatMessage["role"],
  text: string,
  stage: SessionContext["meta"]["stage"],
): ChatMessage {
  return {
    id: createUuidFallback(),
    role,
    text,
    stage,
    createdAt: nowIso(),
  };
}

export function stageAfter(current: SessionContext["meta"]["stage"]) {
  const index = orderedStages.indexOf(current);
  if (index < 0) {
    return "END";
  }
  return orderedStages[Math.min(index + 1, orderedStages.length - 1)];
}

export function buildWelcomeText(language: UiLanguage) {
  return language === "en"
    ? "Hello. I'm a psychological assistant, and I'll help us gently walk through the situation step by step. What would you like me to call you?"
    : "Здравствуйте. Я психологический помощник и помогу спокойно разобрать ситуацию шаг за шагом. Как мне лучше к вам обращаться?";
}

export function isSessionPristine(sessionContext: SessionContext, messages: ChatMessage[]) {
  return (
    sessionContext.meta.messageCount === 0 &&
    sessionContext.meta.stage === "START" &&
    messages.length <= 1
  );
}

export function uniqueStrings(values: string[]) {
  return Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)));
}
