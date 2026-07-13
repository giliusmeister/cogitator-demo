import type { UiLanguage } from "../i18n/ui";
import { getUiCopy } from "../i18n/ui";
import type { ProtocolRecommendation } from "../workflow/protocolRecommendations";
import { workflowSteps, type WorkflowStep } from "../workflow/steps";

interface WorkflowStepMenuProps {
  language: UiLanguage;
  currentStep: WorkflowStep;
  thoughtRecordReady: boolean;
  cognitiveEvaluationReady: boolean;
  behavioralExperimentReady?: boolean;
  downwardArrowReady?: boolean;
  consolidationReady?: boolean;
  recommendations?: ProtocolRecommendation[];
  onRestartThoughtRecord: () => void;
  onOpenCognitiveEvaluation: () => void;
  onOpenBeliefWork: () => void;
  onOpenBehavioralExperiment: () => void;
  onOpenDownwardArrow: () => void;
  onOpenConsolidation: () => void;
}

const RECOMMENDATION_LABELS: Record<string, Record<UiLanguage, string>> = {
  "thought-record": { ru: "Протокол мыслей", en: "Thought record" },
  "cognitive-evaluation": { ru: "Оценка мысли", en: "Thought evaluation" },
  "belief-work": { ru: "Работа с убеждениями", en: "Belief work" },
  "behavioral-experiment": { ru: "Поведенческий эксперимент", en: "Behavioral experiment" },
  "downward-arrow": { ru: "Стрелка вниз", en: "Downward arrow" },
  "consolidation": { ru: "Закрепление навыков", en: "Skills consolidation" },
};

export function WorkflowStepMenu({
  language,
  currentStep,
  thoughtRecordReady,
  cognitiveEvaluationReady,
  behavioralExperimentReady = false,
  downwardArrowReady = false,
  consolidationReady = false,
  recommendations = [],
  onRestartThoughtRecord,
  onOpenCognitiveEvaluation,
  onOpenBeliefWork,
  onOpenBehavioralExperiment,
  onOpenDownwardArrow,
  onOpenConsolidation,
}: WorkflowStepMenuProps) {
  const copy = getUiCopy(language);

  const handleRecommendation = (protocol: WorkflowStep) => {
    switch (protocol) {
      case "thought-record":
        onRestartThoughtRecord();
        break;
      case "cognitive-evaluation":
        onOpenCognitiveEvaluation();
        break;
      case "belief-work":
        onOpenBeliefWork();
        break;
      case "behavioral-experiment":
        onOpenBehavioralExperiment();
        break;
      case "downward-arrow":
        onOpenDownwardArrow();
        break;
      case "consolidation":
        onOpenConsolidation();
        break;
    }
  };

  return (
    <section className="panel side-section">
      <h3>{copy.workflowSteps}</h3>
      <div className="workflow-step-list">
        {workflowSteps.map((step) => {
          const isCurrent = step.id === currentStep;
          const isDisabled =
            (step.id === "cognitive-evaluation" && !thoughtRecordReady) ||
            (step.id === "belief-work" && !cognitiveEvaluationReady) ||
            (step.id === "behavioral-experiment" && !behavioralExperimentReady) ||
            (step.id === "downward-arrow" && !downwardArrowReady) ||
            (step.id === "consolidation" && !consolidationReady);
          const action = step.id === "thought-record"
            ? onRestartThoughtRecord
            : step.id === "cognitive-evaluation"
              ? onOpenCognitiveEvaluation
              : step.id === "behavioral-experiment"
                ? onOpenBehavioralExperiment
                : step.id === "downward-arrow"
                  ? onOpenDownwardArrow
                  : step.id === "consolidation"
                    ? onOpenConsolidation
                    : onOpenBeliefWork;

          return (
            <button
              key={step.id}
              type="button"
              className={`button workflow-step-button ${isCurrent ? "" : "button-secondary"}`}
              disabled={isDisabled}
              onClick={action}
            >
              <span className="workflow-step-head">
                <strong className="workflow-step-title">{step.label[language]}</strong>
                {isCurrent ? (
                  <span className="workflow-step-badge">
                    {copy.currentStep}
                  </span>
                ) : null}
              </span>
              <span className="workflow-step-description">{step.description[language]}</span>
              {isDisabled ? (
                <span className="workflow-step-hint">
                  {step.id === "belief-work"
                    ? copy.cognitiveEvalAfter
                    : step.id === "behavioral-experiment"
                      ? (language === "en" ? "Need at least one thought or belief" : "Нужна хотя бы одна мысль или убеждение")
                      : copy.cognitiveEvalAfterRecord}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      {recommendations.length > 0 ? (
        <div style={{ marginTop: 12 }}>
          <div style={{ fontSize: 13, color: "#4f5b70", marginBottom: 6 }}>
            {language === "en" ? "Suggested next steps:" : "Рекомендуемые следующие шаги:"}
          </div>
          {recommendations.slice(0, 3).map((rec) => (
            <button
              key={rec.protocol}
              type="button"
              className="button button-secondary"
              style={{ width: "100%", textAlign: "left", marginBottom: 4, fontSize: 13 }}
              onClick={() => handleRecommendation(rec.protocol)}
            >
              <strong>{RECOMMENDATION_LABELS[rec.protocol]?.[language] ?? rec.protocol}</strong>
              <span style={{ display: "block", fontSize: 12, color: "#6b7280" }}>{rec.reason}</span>
            </button>
          ))}
        </div>
      ) : null}
    </section>
  );
}
