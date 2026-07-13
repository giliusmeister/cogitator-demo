import { deriveCaseReportReadModel } from "../cbt/caseReadModel";
import type { SessionContext } from "../cbt/sessionContext";
import type { UiLanguage } from "../i18n/ui";
import { getUiCopy } from "../i18n/ui";

interface CognitiveEvaluationSummaryProps {
  language: UiLanguage;
  summary: string;
  sessionContext: SessionContext;
}

export function CognitiveEvaluationSummary({
  language,
  summary,
  sessionContext,
}: CognitiveEvaluationSummaryProps) {
  const copy = getUiCopy(language);
  const extractionNotes = deriveCaseReportReadModel(sessionContext).reviews
    .filter((review) =>
      review.adaptiveThoughtText &&
      review.adaptiveThoughtSourceText &&
      review.adaptiveThoughtText !== review.adaptiveThoughtSourceText,
    )
    .map((review, index) =>
      language === "en"
        ? `Thought ${index + 1}: the balanced thought was auto-extracted from a longer answer: ${review.adaptiveThoughtSourceText}`
        : `Мысль ${index + 1}: сбалансированная мысль была автоматически выделена из более длинного ответа: ${review.adaptiveThoughtSourceText}`,
    );

  function handleExport() {
    if (!summary) {
      return;
    }

    const blob = new Blob(["﻿", summary], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "cbt-cognitive-evaluation-report.md";
    link.click();
    URL.revokeObjectURL(url);
  }

  if (!summary) {
    return null;
  }

  return (
    <section className="panel side-section">
      <h3>{copy.reappraisalReport}</h3>
      <div className="button-row">
        <button
          className="button button-secondary"
          onClick={handleExport}
          type="button"
        >
          {copy.exportMarkdown}
        </button>
      </div>
      <div className="summary" style={{ marginTop: 12 }}>
        {summary}
      </div>
      {extractionNotes.length > 0 ? (
        <div
          className="meta-list"
          style={{ marginTop: 12, fontSize: 13, color: "#4f5b70" }}
        >
          <div style={{ fontWeight: 600 }}>
            {copy.extractionNotes}
          </div>
          {extractionNotes.map((note) => (
            <div key={note}>{note}</div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
