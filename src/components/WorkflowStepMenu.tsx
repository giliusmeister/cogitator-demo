import type { UiLanguage } from "../i18n/ui";
import { workflowSteps, type WorkflowStep } from "../workflow/steps";

interface WorkflowStepMenuProps {
  language: UiLanguage;
  currentStep: WorkflowStep;
  thoughtRecordReady: boolean;
  cognitiveEvaluationReady: boolean;
  onRestartThoughtRecord: () => void;
  onOpenCognitiveEvaluation: () => void;
  onOpenBeliefWork: () => void;
}

export function WorkflowStepMenu({
  language,
  currentStep,
  thoughtRecordReady,
  cognitiveEvaluationReady,
  onRestartThoughtRecord,
  onOpenCognitiveEvaluation,
  onOpenBeliefWork,
}: WorkflowStepMenuProps) {
  return (
    <section className="panel side-section">
      <h3>{language === "en" ? "Workflow steps" : "Шаги сценария"}</h3>
      <div className="workflow-step-list">
        {workflowSteps.map((step) => {
          const isCurrent = step.id === currentStep;
          const isDisabled =
            (step.id === "cognitive-evaluation" && !thoughtRecordReady) ||
            (step.id === "belief-work" && !cognitiveEvaluationReady);
          const action = step.id === "thought-record"
            ? onRestartThoughtRecord
            : step.id === "cognitive-evaluation"
              ? onOpenCognitiveEvaluation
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
                    {language === "en" ? "Current" : "Текущий"}
                  </span>
                ) : null}
              </span>
              <span className="workflow-step-description">{step.description[language]}</span>
              {isDisabled ? (
                <span className="workflow-step-hint">
                  {language === "en"
                    ? step.id === "belief-work"
                      ? "Available after automatic thought evaluation"
                      : "Available after the thought record is filled"
                    : step.id === "belief-work"
                      ? "Доступно после оценки автоматической мысли"
                      : "Доступно после заполнения протокола мыслей"}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
    </section>
  );
}
