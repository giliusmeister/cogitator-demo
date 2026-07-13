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
import { listBeliefsFromCase, listThoughtReviewsFromCase, listAdaptiveThoughtsFromCase } from "../../cbt/caseModelV3Runtime";
import { orderedBeliefWorkStages, type SessionStage } from "../../cbt/stages";
import type { UiLanguage } from "../../i18n/ui";
import { buildBeliefWorkStageBridge, decideBeliefWorkNextStep } from "./flow";
import { getBeliefWorkMissingFields } from "./missingFields";
import { beliefWorkQuestionsByLanguage, buildBeliefWorkQuestion } from "./questions";
import {
  extractLocalBeliefWorkPatch,
  mergeBeliefWorkContext,
  prepareBeliefWorkContext,
  pruneResolvedBeliefWorkClarificationNotes,
} from "./runtime";
import type { CbtBeliefWorkContext } from "./types";

type BeliefWorkStageId =
  | "BELIEF_WORK_THOUGHT_PICK"
  | "DOWNWARD_ARROW"
  | "BELIEF_TEXT"
  | "BELIEF_TYPE"
  | "BELIEF_CONFIDENCE_BEFORE"
  | "BELIEF_EVIDENCE_FOR"
  | "BELIEF_EVIDENCE_AGAINST"
  | "BELIEF_ALTERNATIVES"
  | "BELIEF_ADVANTAGES"
  | "BELIEF_DISADVANTAGES"
  | "ADAPTIVE_BELIEF"
  | "ADAPTIVE_BELIEF_CONFIDENCE"
  | "BELIEF_CONFIDENCE_AFTER"
  | "BELIEF_HOMEWORK";

function stageQuestion(stageId: BeliefWorkStageId) {
  return {
    ru: beliefWorkQuestionsByLanguage.ru[stageId] ?? "",
    en: beliefWorkQuestionsByLanguage.en[stageId] ?? "",
  };
}

const beliefWorkStages: DialogueStageDefinition<CbtBeliefWorkContext>[] = [
  { id: "BELIEF_WORK_THOUGHT_PICK", label: { ru: "Выбор мысли", en: "Thought pick" }, question: stageQuestion("BELIEF_WORK_THOUGHT_PICK") },
  { id: "DOWNWARD_ARROW", label: { ru: "Стрелка вниз", en: "Downward arrow" }, question: stageQuestion("DOWNWARD_ARROW") },
  { id: "BELIEF_TEXT", label: { ru: "Убеждение", en: "Belief text" }, question: stageQuestion("BELIEF_TEXT") },
  { id: "BELIEF_TYPE", label: { ru: "Тип убеждения", en: "Belief type" }, question: stageQuestion("BELIEF_TYPE") },
  { id: "BELIEF_CONFIDENCE_BEFORE", label: { ru: "Доверие до", en: "Confidence before" }, question: stageQuestion("BELIEF_CONFIDENCE_BEFORE") },
  { id: "BELIEF_EVIDENCE_FOR", label: { ru: "За", en: "Evidence for" }, question: stageQuestion("BELIEF_EVIDENCE_FOR") },
  { id: "BELIEF_EVIDENCE_AGAINST", label: { ru: "Против", en: "Evidence against" }, question: stageQuestion("BELIEF_EVIDENCE_AGAINST") },
  { id: "BELIEF_ALTERNATIVES", label: { ru: "Альтернативы", en: "Alternatives" }, question: stageQuestion("BELIEF_ALTERNATIVES") },
  { id: "BELIEF_ADVANTAGES", label: { ru: "Сохранение", en: "Keeping it" }, question: stageQuestion("BELIEF_ADVANTAGES") },
  { id: "BELIEF_DISADVANTAGES", label: { ru: "Изменение", en: "Changing it" }, question: stageQuestion("BELIEF_DISADVANTAGES") },
  { id: "ADAPTIVE_BELIEF", label: { ru: "Новое убеждение", en: "Adaptive belief" }, question: stageQuestion("ADAPTIVE_BELIEF") },
  { id: "ADAPTIVE_BELIEF_CONFIDENCE", label: { ru: "Доверие к новому", en: "New belief confidence" }, question: stageQuestion("ADAPTIVE_BELIEF_CONFIDENCE") },
  { id: "BELIEF_CONFIDENCE_AFTER", label: { ru: "Доверие к старому", en: "Old belief after" }, question: stageQuestion("BELIEF_CONFIDENCE_AFTER") },
  { id: "BELIEF_HOMEWORK", label: { ru: "Домашнее задание", en: "Homework" }, question: stageQuestion("BELIEF_HOMEWORK") },
];

function createInitialBeliefWorkContext(): CbtBeliefWorkContext {
  return {
    downwardArrowSteps: [],
    evidenceFor: [],
    evidenceAgainst: [],
    alternativeExplanations: [],
    advantages: [],
    disadvantages: [],
  };
}

export function buildBeliefWorkLegacyQuestion(
  sessionContext: SessionContext,
  stageId: string,
  _missingFields: string[],
  language: UiLanguage,
) {
  return buildBeliefWorkQuestion(sessionContext, stageId as SessionStage, language);
}

export const beliefWorkDefinition: DialogueDefinition<CbtBeliefWorkContext> = {
  id: "belief-work",
  version: 1,
  title: "Belief Work",
  stages: beliefWorkStages,
  orderedStages: orderedBeliefWorkStages,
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
    return createInitialBeliefWorkContext();
  },
  extractLocal(_params: ExtractLocalParams<CbtBeliefWorkContext>) {
    return {};
  },
  mergeContext(params: MergeContextParams<CbtBeliefWorkContext>) {
    return params.localPatched;
  },
  getMissingFields(params: MissingFieldsParams<CbtBeliefWorkContext>) {
    return getBeliefWorkMissingFields(params.state as unknown as SessionContext, params.stageId as SessionStage);
  },
  buildQuestion(params: BuildQuestionParams<CbtBeliefWorkContext>) {
    return buildBeliefWorkQuestion(params.state as unknown as SessionContext, params.stageId as SessionStage, params.language);
  },
  buildBridge(params: BuildBridgeParams<CbtBeliefWorkContext>) {
    return buildBeliefWorkStageBridge(params.fromStageId as SessionStage, params.toStageId as SessionStage, params.language);
  },
  buildSummary(_params: BuildSummaryParams<CbtBeliefWorkContext>) {
    return "";
  },
  repairForSummary(context) {
    return context;
  },
  createInitialLegacySessionContext() {
    throw new Error("Use prepareBeliefWorkContext() to start this dialogue from an existing thought review.");
  },
  extractLegacySessionPatch({ sessionContext, message, previousBotMessage }) {
    return extractLocalBeliefWorkPatch(sessionContext, message, previousBotMessage);
  },
  mergeLegacySessionContext({ current, localPatched }) {
    return mergeBeliefWorkContext(current, localPatched);
  },
  getLegacyMissingFields(sessionContext, stageId) {
    return getBeliefWorkMissingFields(sessionContext, stageId as SessionStage);
  },
  buildLegacyQuestion: buildBeliefWorkLegacyQuestion,
  buildLegacyBridge(fromStageId, toStageId, language) {
    return buildBeliefWorkStageBridge(fromStageId as SessionStage, toStageId as SessionStage, language);
  },
  decideLegacyNextStep(sessionContext, language) {
    return decideBeliefWorkNextStep(sessionContext, language);
  },
  isReady(sessionContext) {
    return listBeliefsFromCase(sessionContext).length > 0 || listThoughtReviewsFromCase(sessionContext).length > 0 || listAdaptiveThoughtsFromCase(sessionContext).length > 0;
  },
  pruneClarificationNotes(sessionContext) {
    return {
      ...sessionContext,
      unclearPoints: pruneResolvedBeliefWorkClarificationNotes(sessionContext),
    };
  },
};

export { prepareBeliefWorkContext };
