import type { SessionContext } from "../cbt/sessionContext";
import type { UiLanguage } from "../i18n/ui";
import { getUiCopy } from "../i18n/ui";

interface TherapistSummaryProps {
  language: UiLanguage;
  summary: string;
  repairPreview: string;
  repairApplied: boolean;
  sessionContext: SessionContext;
}

export function TherapistSummary({
  language,
  summary,
  repairPreview,
  repairApplied,
  sessionContext,
}: TherapistSummaryProps) {
  const copy = getUiCopy(language);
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
    "thought-like": copy.rawStatementThoughtLike ?? "thought-like",
    unknown: copy.rawStatementUnknown,
  } as const;

  function handleExport() {
    if (!summary) {
      return;
    }

    const blob = new Blob(["﻿", summary], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "cbt-case-report.md";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section className="panel side-section">
      <h3>{copy.therapistSummary}</h3>
      <div className="button-row">
        <button
          className="button button-secondary"
          onClick={handleExport}
          type="button"
          disabled={!summary}
        >
          {copy.exportMarkdown}
        </button>
      </div>
      <div
        className="meta-list"
        style={{ marginTop: 12, marginBottom: 12, fontSize: 13, color: "#4f5b70" }}
      >
        <div>{copy.repairPreviewTitle}: {repairApplied ? copy.repairApplied : copy.repairNotNeeded}</div>
        <div>{copy.repairPreviewEmotions}: {repairPreview}</div>
        <div>{copy.repairPreviewSource}: {sessionContext.unclearPoints.length > 0 ? copy.unclearPoints : copy.none}</div>
        <div>{copy.thoughtStatus}: {thoughtStatusLabels[sessionContext.runtime.intake.thoughtStatus]}</div>
        <div>
          {copy.rawStatements}: {sessionContext.runtime.intake.rawStatements.length > 0
            ? sessionContext.runtime.intake.rawStatements
                .map((item) => `${item.text} (${rawKindLabels[item.kind]})`)
                .join("; ")
            : copy.none}
        </div>
      </div>
      <details className="collapsible-block">
        <summary>{copy.therapistSummary}</summary>
        <div className="summary" style={{ marginTop: 12 }}>{summary || copy.summaryMissing}</div>
      </details>
    </section>
  );
}
