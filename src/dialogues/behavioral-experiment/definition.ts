import type {
  DialogueDefinition,
  DialogueStageDefinition,
} from "../../dialogue-core/types";
import type { SessionContext } from "../../cbt/sessionContext";
import { orderedBehavioralExperimentStages } from "../../cbt/stages";
import type { UiLanguage } from "../../i18n/ui";
import { decideBehavioralExperimentNextStep } from "./flow";
import { getBehavioralExperimentMissingFields } from "./missingFields";
import { buildBehavioralExperimentQuestion } from "./questions";
import { extractBehavioralExperimentPatch } from "./runtime";
import type { CbtBehavioralExperimentContext } from "./types";

type BEStageId =
  | "BE_THOUGHT_PICK"
  | "BE_PREDICTION"
  | "BE_PREDICTION_PROBABILITY"
  | "BE_PLANNED_ACTION"
  | "BE_CONDITIONS"
  | "BE_SAFETY_LIMITS"
  | "BE_PLANNED_DATE"
  | "BE_PLAN_REVIEW"
  | "BE_OBSERVED_RESULT"
  | "BE_ACTUAL_OUTCOME_PROBABILITY"
  | "BE_LEARNING"
  | "BE_BELIEF_AFTER";

function beStageLabel(stageId: BEStageId): Record<UiLanguage, string> {
  const labels: Record<BEStageId, Record<UiLanguage, string>> = {
    BE_THOUGHT_PICK: { ru: "Выбор мысли/убеждения", en: "Pick thought/belief" },
    BE_PREDICTION: { ru: "Предсказание", en: "Prediction" },
    BE_PREDICTION_PROBABILITY: { ru: "Вероятность предсказания", en: "Prediction probability" },
    BE_PLANNED_ACTION: { ru: "Запланированное действие", en: "Planned action" },
    BE_CONDITIONS: { ru: "Условия", en: "Conditions" },
    BE_SAFETY_LIMITS: { ru: "Границы безопасности", en: "Safety limits" },
    BE_PLANNED_DATE: { ru: "Плановая дата", en: "Planned date" },
    BE_PLAN_REVIEW: { ru: "Обзор плана", en: "Plan review" },
    BE_OBSERVED_RESULT: { ru: "Наблюдаемый результат", en: "Observed result" },
    BE_ACTUAL_OUTCOME_PROBABILITY: { ru: "Реальная вероятность", en: "Actual outcome probability" },
    BE_LEARNING: { ru: "Вывод", en: "Learning" },
    BE_BELIEF_AFTER: { ru: "Убеждение после", en: "Belief after" },
  };
  return labels[stageId];
}

const behavioralExperimentStages: DialogueStageDefinition<CbtBehavioralExperimentContext>[] = [
  ...orderedBehavioralExperimentStages
    .filter((s) => s !== "END")
    .map((stageId) => ({
      id: stageId,
      label: beStageLabel(stageId as BEStageId),
      question: beStageLabel(stageId as BEStageId),
    })),
];

export const behavioralExperimentDefinition: DialogueDefinition<CbtBehavioralExperimentContext> = {
  id: "behavioral-experiment",
  version: 1,
  title: "Behavioral Experiment",
  stages: behavioralExperimentStages,
  orderedStages: orderedBehavioralExperimentStages,
  createInitialContext() {
    return {
      safetyLimits: [],
      safetyBehaviorsToReduce: [],
      stepsMode: "plan",
    };
  },
  createInitialBaseContext() {
    return {
      risks: {
        suicidalThoughts: "unknown",
        selfHarm: "unknown",
        dangerToOthers: "unknown",
        alcoholOrDrugs: "unknown",
        medication: "unknown",
      },
      unclearPoints: [],
    };
  },
  extractLocal() {
    return {};
  },
  mergeContext(params) {
    return params.localPatched;
  },
  getMissingFields(params) {
    return getBehavioralExperimentMissingFields(
      params.state as unknown as SessionContext,
      params.stageId,
    );
  },
  buildQuestion(params) {
    return buildBehavioralExperimentQuestion(
      params.state as unknown as SessionContext,
      params.stageId,
      params.language,
    );
  },
  buildSummary() {
    return "";
  },
  repairForSummary(context) {
    return context;
  },
  isReady(sessionContext) {
    const thoughtRecord = sessionContext.caseDataV3.thoughtRecords?.[0];
    const hasThought = Boolean(thoughtRecord?.thoughts?.length);
    const hasBeliefs = (sessionContext.caseDataV3.beliefs?.length ?? 0) > 0;
    return hasThought || hasBeliefs;
  },
  placeholderMessage(language) {
    return language === "en"
      ? "You need at least one thought or belief to design an experiment. Complete the thought record first."
      : "Для проведения эксперимента нужна хотя бы одна мысль или убеждение. Сначала заполните протокол мыслей.";
  },
  createInitialLegacySessionContext() {
    throw new Error("Use prepareBehavioralExperimentContext() to start this dialogue.");
  },
  extractLegacySessionPatch({ sessionContext, message }) {
    const patch = extractBehavioralExperimentPatch(sessionContext, message);
    return patch as Partial<SessionContext>;
  },
  mergeLegacySessionContext({ current, localPatched }) {
    return { ...current, ...localPatched } as SessionContext;
  },
  getLegacyMissingFields(sessionContext, stageId) {
    return getBehavioralExperimentMissingFields(sessionContext, stageId);
  },
  buildLegacyQuestion(_sessionContext, stageId, _missingFields, language) {
    return buildBehavioralExperimentQuestion(
      _sessionContext,
      stageId,
      language,
    );
  },
  decideLegacyNextStep(sessionContext, language) {
    return decideBehavioralExperimentNextStep(sessionContext, language);
  },
};
