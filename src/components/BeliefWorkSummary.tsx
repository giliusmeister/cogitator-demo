import type { UiLanguage } from "../i18n/ui";
import { getUiCopy } from "../i18n/ui";

interface BeliefWorkSummaryProps {
  language: UiLanguage;
  summary: string;
}

export function BeliefWorkSummary({ language, summary }: BeliefWorkSummaryProps) {
  const copy = getUiCopy(language);

  function handleExport() {
    if (!summary) {
      return;
    }

    const blob = new Blob(["п»ї", summary], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "cbt-belief-work-report.md";
    link.click();
    URL.revokeObjectURL(url);
  }

  if (!summary) {
    return null;
  }

  return (
    <section className="panel side-section">
      <h3>{language === "en" ? "Belief work report" : "Отчет по работе с убеждениями"}</h3>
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
