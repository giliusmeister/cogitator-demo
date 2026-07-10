import { useEffect, useState } from "react";
import type { AppAiProvider } from "../ai/models";
import {
  aiProviderRetryStatusEvent,
  type AiProviderRetryStatusDetail,
} from "../ai/providers/openAiCompatibleProvider";
import type { ChatMessage, SessionContext } from "../cbt/sessionContext";
import type { UiLanguage } from "../i18n/ui";
import { getUiCopy, stageLabelsByLanguage } from "../i18n/ui";
import type { WorkflowStep } from "../workflow/steps";
import { MessageInput } from "./MessageInput";
import { MessageList } from "./MessageList";

interface ChatProps {
  provider: AppAiProvider;
  uiLanguage: UiLanguage;
  currentWorkflowStep: WorkflowStep;
  sessionContext: SessionContext;
  messages: ChatMessage[];
  isBusy: boolean;
  error?: string;
  onLanguageChange: (language: UiLanguage) => void;
  onSendMessage: (message: string) => Promise<void>;
  onReset: () => void;
}

export function Chat({
  provider,
  uiLanguage,
  currentWorkflowStep,
  sessionContext,
  messages,
  isBusy,
  error,
  onLanguageChange,
  onSendMessage,
  onReset,
}: ChatProps) {
  const copy = getUiCopy(uiLanguage);
  const stageLabels = stageLabelsByLanguage[uiLanguage];
  const [retryStatus, setRetryStatus] = useState<AiProviderRetryStatusDetail | null>(null);

  useEffect(() => {
    function handleRetryStatus(event: Event) {
      const customEvent = event as CustomEvent<AiProviderRetryStatusDetail>;
      if (customEvent.detail.provider !== provider) {
        return;
      }

      if (customEvent.detail.phase === "idle") {
        setRetryStatus(null);
        return;
      }

      setRetryStatus(customEvent.detail);
    }

    window.addEventListener(aiProviderRetryStatusEvent, handleRetryStatus as EventListener);
    return () => {
      window.removeEventListener(aiProviderRetryStatusEvent, handleRetryStatus as EventListener);
    };
  }, [provider]);

  const retryMessage = retryStatus
    ? `${copy.retrying} (${retryStatus.attempt}/${retryStatus.maxRetries})... ${copy.retryIn} ${Math.max(1, Math.ceil(retryStatus.waitMs / 1000))}s`
    : null;

  return (
    <section className="panel chat-panel">
      <header className="chat-header">
        <h1 className="chat-title">CBT Cogitator</h1>
        <p className="chat-subtitle">{copy.appSubtitle}</p>
        <div className="status-row">
          <span className="status-pill">
            {copy.stage}: {stageLabels[sessionContext.meta.stage]}
          </span>
          <span className="status-pill">
            {copy.provider}: {provider}
          </span>
          <span className="status-pill">
            {uiLanguage === "en" ? "Scenario" : "Сценарий"}: {currentWorkflowStep}
          </span>
          <span className="status-pill">
            {copy.inputTokens}: ~{sessionContext.meta.estimatedInputTokens} {copy.tokensSuffix}
          </span>
          <span className="status-pill">
            {copy.outputTokens}: ~{sessionContext.meta.estimatedOutputTokens} {copy.tokensSuffix}
          </span>
        </div>
        <div className="field-grid" style={{ marginTop: 16, maxWidth: 220 }}>
          <label>
            <div style={{ marginBottom: 6 }}>{copy.language}</div>
            <select
              className="select"
              value={uiLanguage}
              onChange={(event) => onLanguageChange(event.target.value as UiLanguage)}
            >
              <option value="ru">{copy.languageRu}</option>
              <option value="en">{copy.languageEn}</option>
            </select>
          </label>
        </div>
        <p style={{ color: "#4f5b70", marginBottom: 0 }}>{copy.providerHint}</p>
        {retryMessage ? (
          <p style={{ color: "#8a5a00", marginBottom: 0 }}>{retryMessage}</p>
        ) : null}
        {error ? (
          <p style={{ color: "#9f2a2a", marginBottom: 0 }}>
            {copy.error}: {error}
          </p>
        ) : null}
      </header>
      <MessageList messages={messages} isBusy={isBusy} />
      <MessageInput
        disabled={isBusy}
        language={uiLanguage}
        onSubmit={onSendMessage}
        onReset={onReset}
      />
    </section>
  );
}
