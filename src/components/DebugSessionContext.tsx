import type { SessionStage } from "../cbt/stages";
import type { SessionContext } from "../cbt/sessionContext";
import {
  getUiCopy,
  normalizeUiLanguage,
  stageLabelsByLanguage,
  type UiLanguage,
} from "../i18n/ui";

interface SnapshotListItem {
  index: number;
  stage: SessionStage;
  messageCount: number;
  hasSummary: boolean;
}

interface DebugSessionContextProps {
  language: UiLanguage;
  historyIndex: number;
  historyLength: number;
  sessionContext: SessionContext;
  snapshotItems: SnapshotListItem[];
  onPrevious: () => void;
  onNext: () => void;
  onReprocessStep: () => void;
  canReprocessStep: boolean;
  onJumpToSnapshot: (index: number) => void;
}

export function DebugSessionContext({
  language,
  historyIndex,
  historyLength,
  sessionContext,
  snapshotItems,
  onPrevious,
  onNext,
  onReprocessStep,
  canReprocessStep,
  onJumpToSnapshot,
}: DebugSessionContextProps) {
  const safeLanguage = normalizeUiLanguage(language);
  const copy = getUiCopy(safeLanguage);
  const stageLabels = stageLabelsByLanguage[safeLanguage];
  const stageLabel = stageLabels[sessionContext.meta.stage] ?? sessionContext.meta.stage;
  const thoughtStatusLabels = {
    unknown: copy.thoughtStatusUnknown,
    reported: copy.thoughtStatusReported,
    deferred: copy.thoughtStatusDeferred,
  } as const;
  const rawKindLabels = {
    emotion: copy.rawStatementEmotion,
    interpretation: copy.rawStatementInterpretation,
    metaphor: copy.rawStatementMetaphor,
    state: copy.rawStatementState,
    unknown: copy.rawStatementUnknown,
  } as const;

  function handleExportSessionContextJson() {
    const blob = new Blob([`${JSON.stringify(sessionContext, null, 2)}\n`], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const safeStage = sessionContext.meta.stage.toLowerCase();

    link.href = url;
    link.download = `session-context-${safeStage}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="panel side-section">
      <h3>SessionContext</h3>
      <div className="meta-list" style={{ marginBottom: 12 }}>
        <div>{copy.history}: {historyIndex + 1} / {historyLength}</div>
        <div>{copy.stage}: {stageLabel}</div>
        <div>{copy.thoughtStatus}: {thoughtStatusLabels[sessionContext.runtime.intake.thoughtStatus]}</div>
        <div>{copy.rawStatements}: {sessionContext.runtime.intake.rawStatements.length}</div>
      </div>
      <div className="button-row" style={{ marginBottom: 12 }}>
        <button
          type="button"
          className="button button-secondary"
          onClick={onPrevious}
          disabled={historyIndex <= 0}
        >
          {copy.historyBack}
        </button>
        <button
          type="button"
          className="button button-secondary"
          onClick={onNext}
          disabled={historyIndex >= historyLength - 1}
        >
          {copy.historyForward}
        </button>
        <button
          type="button"
          className="button button-secondary"
          onClick={onReprocessStep}
          disabled={!canReprocessStep}
        >
          {copy.historyReprocess}
        </button>
      </div>
      <div style={{ marginBottom: 12 }}>
        <div style={{ fontSize: 12, marginBottom: 8, color: "#4f5b70" }}>
          {copy.historyJump}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 220, overflowY: "auto" }}>
          {snapshotItems.map((item) => {
            const isCurrent = item.index === historyIndex;
            const label = stageLabels[item.stage] ?? item.stage;
            const meta = `${item.messageCount} ${copy.snapshotMessages}`;
            const extra = item.hasSummary ? ` · ${copy.summaryReadyShort}` : "";

            return (
              <button
                key={item.index}
                type="button"
                className="button button-secondary"
                onClick={() => onJumpToSnapshot(item.index)}
                disabled={isCurrent}
                style={{
                  justifyContent: "flex-start",
                  textAlign: "left",
                  opacity: isCurrent ? 0.75 : 1,
                }}
              >
                {item.index + 1}. {label} · {meta}{extra}{isCurrent ? ` · ${copy.historyCurrent}` : ""}
              </button>
            );
          })}
        </div>
      </div>
      <details style={{ marginBottom: 12 }}>
        <summary style={{ cursor: "pointer", marginBottom: 8 }}>{copy.rawStatements}</summary>
        <div className="meta-list">
          {sessionContext.runtime.intake.rawStatements.length > 0 ? (
            sessionContext.runtime.intake.rawStatements.map((item, index) => (
              <div key={`${item.text}-${index}`}>
                {index + 1}. {item.text} ({copy.rawStatementKind}: {rawKindLabels[item.kind]})
              </div>
            ))
          ) : (
            <div>{copy.none}</div>
          )}
        </div>
      </details>
      <details>
        <summary style={{ cursor: "pointer", marginBottom: 8 }}>Raw SessionContext JSON</summary>
        <div className="button-row" style={{ marginBottom: 12 }}>
          <button
            type="button"
            className="button button-secondary"
            onClick={handleExportSessionContextJson}
          >
            {copy.exportSessionContextJson}
          </button>
        </div>
        <pre className="debug-box">
          {JSON.stringify(sessionContext, null, 2)}
        </pre>
      </details>
    </section>
  );
}
