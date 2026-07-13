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
import {
  createInitialSessionContext,
  type SessionContext,
} from "../../cbt/sessionContext";
import { orderedThoughtRecordStages, type SessionStage } from "../../cbt/stages";
import type { UiLanguage } from "../../i18n/ui";
import { mergeDeep } from "../../utils/jsonPatch";
import { getThoughtRecordFromCase } from "../../cbt/caseModelV3Runtime";
import { buildCbtBridge, decideCbtNextStep } from "./flow";
import {
  buildCbtBridgeFromDialogue,
  buildCbtQuestionForStage,
  buildCbtQuestionFromDialogue,
  cbtStageQuestionsByLanguage,
} from "./questions";
import { getCbtMissingFields, getCbtMissingFieldsFromDialogue } from "./missingFields";
import {
  extractLocalCbtPatch,
  mergeAiIntoCbtContext,
  pruneResolvedCbtClarificationNotes,
  syncCbtMainEmotions,
} from "./runtime";
import type { CbtIntakeContext } from "./types";

type CbtStageId =
  | "START"
  | "MAIN_COMPLAINT"
  | "EPISODE_SELECTION"
  | "CBT_THOUGHT"
  | "CBT_EMOTION"
  | "CBT_BODY"
  | "CBT_BEHAVIOR"
  | "CBT_CONSEQUENCES"
  | "RISK_SCREENING"
  | "GOALS"
  | "EXPECTATIONS"
  | "AGENDA"
  | "SUMMARY_FOR_THERAPIST";

function stageQuestion(stageId: CbtStageId) {
  return {
    ru: cbtStageQuestionsByLanguage.ru[stageId] ?? "",
    en: cbtStageQuestionsByLanguage.en[stageId] ?? "",
  };
}

const cbtIntakeStages: DialogueStageDefinition<CbtIntakeContext>[] = [
  { id: "START", label: { ru: "Старт", en: "Start" }, question: stageQuestion("START") },
  { id: "MAIN_COMPLAINT", label: { ru: "Основной запрос", en: "Main complaint" }, question: stageQuestion("MAIN_COMPLAINT") },
  { id: "EPISODE_SELECTION", label: { ru: "Выбор эпизода", en: "Episode selection" }, question: stageQuestion("EPISODE_SELECTION") },
  { id: "CBT_THOUGHT", label: { ru: "Мысли", en: "Thoughts" }, question: stageQuestion("CBT_THOUGHT") },
  { id: "CBT_EMOTION", label: { ru: "Эмоции", en: "Emotions" }, question: stageQuestion("CBT_EMOTION") },
  { id: "CBT_BODY", label: { ru: "Телесные реакции", en: "Body reactions" }, question: stageQuestion("CBT_BODY") },
  { id: "CBT_BEHAVIOR", label: { ru: "Поведение", en: "Behavior" }, question: stageQuestion("CBT_BEHAVIOR") },
  { id: "CBT_CONSEQUENCES", label: { ru: "Последствия", en: "Consequences" }, question: stageQuestion("CBT_CONSEQUENCES") },
  { id: "RISK_SCREENING", label: { ru: "Риски", en: "Risk screening" }, kind: "risk", question: stageQuestion("RISK_SCREENING") },
  { id: "GOALS", label: { ru: "Цели", en: "Goals" }, question: stageQuestion("GOALS") },
  { id: "EXPECTATIONS", label: { ru: "Ожидания", en: "Expectations" }, question: stageQuestion("EXPECTATIONS") },
  { id: "AGENDA", label: { ru: "Повестка", en: "Agenda" }, question: stageQuestion("AGENDA") },
  { id: "SUMMARY_FOR_THERAPIST", label: { ru: "Резюме", en: "Summary" }, kind: "summary", question: stageQuestion("SUMMARY_FOR_THERAPIST") },
];

function createInitialCbtIntakeContext(): CbtIntakeContext {
  return {
    currentState: {
      mainEmotions: [],
    },
    expectations: {},
    agendaItems: [],
  };
}

function buildLegacyQuestion(
  sessionContext: SessionContext,
  stageId: string,
  missingFields: string[],
  language: UiLanguage,
) {
  return buildCbtQuestionForStage(
    sessionContext,
    stageId as SessionStage,
    missingFields,
    language,
  );
}

export const cbtIntakeDefinition: DialogueDefinition<CbtIntakeContext> = {
  id: "thought-record",
  version: 1,
  title: "Thought Record Protocol",
  stages: cbtIntakeStages,
  orderedStages: orderedThoughtRecordStages,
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
    return createInitialCbtIntakeContext();
  },
  extractLocal(_params: ExtractLocalParams<CbtIntakeContext>) {
    return {};
  },
  mergeContext(params: MergeContextParams<CbtIntakeContext>) {
    return params.aiPatched;
  },
  getMissingFields(params: MissingFieldsParams<CbtIntakeContext>) {
    return getCbtMissingFieldsFromDialogue(params);
  },
  buildQuestion(params: BuildQuestionParams<CbtIntakeContext>) {
    return buildCbtQuestionFromDialogue(params);
  },
  buildBridge(params: BuildBridgeParams<CbtIntakeContext>) {
    return buildCbtBridgeFromDialogue(params);
  },
  buildSummary(_params: BuildSummaryParams<CbtIntakeContext>) {
    return "";
  },
  repairForSummary(context: CbtIntakeContext) {
    return context;
  },
  createInitialLegacySessionContext() {
    return createInitialSessionContext();
  },
  extractLegacySessionPatch({ sessionContext, message, previousBotMessage }) {
    const patch = extractLocalCbtPatch(sessionContext, message, previousBotMessage);
    return syncCbtMainEmotions(mergeDeep(sessionContext, patch));
  },
  mergeLegacySessionContext({ localPatched, aiPatched, message, stage }) {
    return syncCbtMainEmotions(
      mergeAiIntoCbtContext(
        localPatched,
        aiPatched,
        message,
        stage as SessionStage,
      ),
    );
  },
  getLegacyMissingFields(sessionContext, stageId) {
    return getCbtMissingFields(sessionContext, stageId as SessionStage);
  },
  buildLegacyQuestion,
  buildLegacyBridge(fromStageId, toStageId, language) {
    return buildCbtBridge(
      fromStageId as SessionStage,
      toStageId as SessionStage,
      language,
    );
  },
  decideLegacyNextStep(sessionContext, language) {
    return decideCbtNextStep(sessionContext, language);
  },
  isReady(sessionContext) {
    const episode = getThoughtRecordFromCase(sessionContext);
    return Boolean(
      episode.situation &&
        episode.thoughts.length > 0 &&
        episode.emotions.length > 0 &&
        episode.bodyReactions.length > 0,
    );
  },
  pruneClarificationNotes(sessionContext) {
    return {
      ...sessionContext,
      unclearPoints: pruneResolvedCbtClarificationNotes(sessionContext),
    };
  },
  postProcessContext(sessionContext) {
    return syncCbtMainEmotions(sessionContext);
  },
};
