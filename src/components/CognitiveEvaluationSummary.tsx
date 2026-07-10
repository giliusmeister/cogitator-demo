import type { UiLanguage } from "../i18n/ui";
import { getUiCopy } from "../i18n/ui";

interface CognitiveEvaluationSummaryProps {
  language: UiLanguage;
  summary: string;
}

export function CognitiveEvaluationSummary({ language, summary }: CognitiveEvaluationSummaryProps) {
  const copy = getUiCopy(language);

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
      <h3>{language === "en" ? "Reappraisal report" : "Отчет по переосмыслению"}</h3>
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
    </section>
  );
}
