import type {
  BuildBridgeParams,
  BuildQuestionParams,
  BuildSummaryParams,
  DialogueDefinition,
  DialogueStageDefinition,
  ExtractLocalParams,
  MergeContextParams,
  MissingFieldsParams,
} from "../../dialogue-core/types";
import type { SessionContext } from "../../cbt/sessionContext";
import { listAdaptiveThoughtsFromCase, listThoughtReviewsFromCase } from "../../cbt/caseModelV3Runtime";
import { orderedCognitiveEvaluationStages, type SessionStage } from "../../cbt/stages";
import type { UiLanguage } from "../../i18n/ui";
import { buildCognitiveEvaluationStageBridge, decideCognitiveEvaluationNextStep } from "./flow";
import { getCognitiveEvaluationMissingFields } from "./missingFields";
import { buildCognitiveEvaluationQuestion, cognitiveEvaluationQuestionsByLanguage } from "./questions";
import {
  extractLocalCognitiveEvaluationPatch,
  mergeCognitiveEvaluationContext,
  prepareCognitiveEvaluationContext,
} from "./runtime";
import type { CbtCognitiveEvaluationContext } from "./types";

type CognitiveEvaluationStageId =
  | "THOUGHT_PICK"
  | "BELIEF_BEFORE"
  | "EVIDENCE_FOR"
  | "EVIDENCE_AGAINST"
  | "ALTERNATIVE_EXPLANATIONS"
  | "DISTANCING"
  | "USEFULNESS_CHECK"
  | "ADAPTIVE_THOUGHT"
  | "BELIEF_ADAPTIVE"
  | "BELIEF_AFTER"
  | "EMOTION_RECHECK";

function stageQuestion(stageId: CognitiveEvaluationStageId) {
  return {
    ru: cognitiveEvaluationQuestionsByLanguage.ru[stageId] ?? "",
    en: cognitiveEvaluationQuestionsByLanguage.en[stageId] ?? "",
  };
}

const cognitiveEvaluationStages: DialogueStageDefinition<CbtCognitiveEvaluationContext>[] = [
  { id: "THOUGHT_PICK", label: { ru: "Выбор мысли", en: "Thought pick" }, question: stageQuestion("THOUGHT_PICK") },
  { id: "BELIEF_BEFORE", label: { ru: "Доверие до", en: "Belief before" }, question: stageQuestion("BELIEF_BEFORE") },
  { id: "EVIDENCE_FOR", label: { ru: "Доказательства за", en: "Evidence for" }, question: stageQuestion("EVIDENCE_FOR") },
  { id: "EVIDENCE_AGAINST", label: { ru: "Доказательства против", en: "Evidence against" }, question: stageQuestion("EVIDENCE_AGAINST") },
  { id: "ALTERNATIVE_EXPLANATIONS", label: { ru: "Альтернативы", en: "Alternative explanations" }, question: stageQuestion("ALTERNATIVE_EXPLANATIONS") },
  { id: "DISTANCING", label: { ru: "Дистанцирование", en: "Distancing" }, question: stageQuestion("DISTANCING") },
  { id: "USEFULNESS_CHECK", label: { ru: "Полезность", en: "Usefulness" }, question: stageQuestion("USEFULNESS_CHECK") },
  { id: "ADAPTIVE_THOUGHT", label: { ru: "Адаптивная мысль", en: "Adaptive thought" }, question: stageQuestion("ADAPTIVE_THOUGHT") },
  { id: "BELIEF_ADAPTIVE", label: { ru: "Доверие к новой мысли", en: "Belief in balanced thought" }, question: stageQuestion("BELIEF_ADAPTIVE") },
  { id: "BELIEF_AFTER", label: { ru: "Доверие к исходной после", en: "Belief in original thought after" }, question: stageQuestion("BELIEF_AFTER") },
  { id: "EMOTION_RECHECK", label: { ru: "Изменение эмоций", en: "Emotion recheck" }, question: stageQuestion("EMOTION_RECHECK") },
];

function createInitialCognitiveEvaluationContext(): CbtCognitiveEvaluationContext {
  return {
    evidenceFor: [],
    evidenceAgainst: [],
    alternativeExplanations: [],
    cognitiveDistortions: [],
    emotionShift: [],
  };
}

export function buildCognitiveEvaluationLegacyQuestion(
  sessionContext: SessionContext,
  stageId: string,
  _missingFields: string[],
  language: UiLanguage,
) {
  return buildCognitiveEvaluationQuestion(sessionContext, stageId as SessionStage, language);
}

export const cognitiveEvaluationDefinition: DialogueDefinition<CbtCognitiveEvaluationContext> = {
  id: "cognitive-evaluation",
  version: 1,
  title: "Automatic Thought Evaluation",
  stages: cognitiveEvaluationStages,
  orderedStages: orderedCognitiveEvaluationStages,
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
  createInitialContext() {
    return createInitialCognitiveEvaluationContext();
  },
  extractLocal(_params: ExtractLocalParams<CbtCognitiveEvaluationContext>) {
    return {};
  },
  mergeContext(params: MergeContextParams<CbtCognitiveEvaluationContext>) {
    return params.localPatched;
  },
  getMissingFields(params: MissingFieldsParams<CbtCognitiveEvaluationContext>) {
    return getCognitiveEvaluationMissingFields(params.state as unknown as SessionContext, params.stageId as SessionStage);
  },
  buildQuestion(params: BuildQuestionParams<CbtCognitiveEvaluationContext>) {
    return buildCognitiveEvaluationQuestion(params.state as unknown as SessionContext, params.stageId as SessionStage, params.language);
  },
  buildBridge(params: BuildBridgeParams<CbtCognitiveEvaluationContext>) {
    return buildCognitiveEvaluationStageBridge(params.fromStageId as SessionStage, params.toStageId as SessionStage, params.language);
  },
  buildSummary(_params: BuildSummaryParams<CbtCognitiveEvaluationContext>) {
    return "";
  },
  repairForSummary(context: CbtCognitiveEvaluationContext) {
    return context;
  },
  createInitialLegacySessionContext() {
    throw new Error("Use prepareCognitiveEvaluationContext() to start this dialogue from an existing thought record.");
  },
  extractLegacySessionPatch({ sessionContext, message, previousBotMessage }) {
    return extractLocalCognitiveEvaluationPatch(sessionContext, message, previousBotMessage);
  },
  mergeLegacySessionContext({ current, localPatched }) {
    return mergeCognitiveEvaluationContext(current, localPatched);
  },
  getLegacyMissingFields(sessionContext, stageId) {
    return getCognitiveEvaluationMissingFields(sessionContext, stageId as SessionStage);
  },
  buildLegacyQuestion: buildCognitiveEvaluationLegacyQuestion,
  buildLegacyBridge(fromStageId, toStageId, language) {
    return buildCognitiveEvaluationStageBridge(fromStageId as SessionStage, toStageId as SessionStage, language);
  },
  decideLegacyNextStep(sessionContext, language) {
    return decideCognitiveEvaluationNextStep(sessionContext, language);
  },
  isReady(sessionContext) {
    return listThoughtReviewsFromCase(sessionContext).length > 0 || listAdaptiveThoughtsFromCase(sessionContext).length > 0;
  },
  placeholderMessage(language) {
    return language === "en"
      ? "The thought record is ready. The next step here will be automatic thought evaluation. For now, you can review the thought record on the right or restart the first scenario."
      : "Протокол мыслей уже заполнен. Следующим шагом здесь будет сценарий оценки автоматической мысли. Пока можно просмотреть протокол справа или заново пройти первый сценарий.";
  },
};

export { prepareCognitiveEvaluationContext };
