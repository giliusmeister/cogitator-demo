import { deriveCaseReportReadModel } from "../cbt/caseReadModel";
import type { SessionContext } from "../cbt/sessionContext";
import type { UiLanguage } from "../i18n/ui";
import { getUiCopy } from "../i18n/ui";

interface BeliefWorkSummaryProps {
  language: UiLanguage;
  summary: string;
  sessionContext: SessionContext;
}

export function BeliefWorkSummary({
  language,
  summary,
  sessionContext,
}: BeliefWorkSummaryProps) {
  const copy = getUiCopy(language);
  const readModel = deriveCaseReportReadModel(sessionContext);
  const extractionNotes = readModel.beliefReviews.flatMap((review, index) => {
    const notes: string[] = [];

    if (
      review.adaptiveBeliefText &&
      review.adaptiveBeliefSourceText &&
      review.adaptiveBeliefText !== review.adaptiveBeliefSourceText
    ) {
      notes.push(
        language === "en"
          ? `Belief ${index + 1}: the adaptive belief was auto-extracted from a longer answer: ${review.adaptiveBeliefSourceText}`
          : `Убеждение ${index + 1}: новое убеждение было автоматически выделено из более длинного ответа: ${review.adaptiveBeliefSourceText}`,
      );
    }

    if (
      review.homework &&
      review.homeworkSourceText &&
      review.homework !== review.homeworkSourceText
    ) {
      notes.push(
        language === "en"
          ? `Belief ${index + 1}: the homework was auto-extracted from a longer answer: ${review.homeworkSourceText}`
          : `Убеждение ${index + 1}: домашнее задание было автоматически выделено из более длинного ответа: ${review.homeworkSourceText}`,
      );
    }

    return notes;
  });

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
      <h3>{copy.beliefWorkReport}</h3>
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
