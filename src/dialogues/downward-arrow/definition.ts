import type {
  DialogueDefinition,
  DialogueStageDefinition,
} from "../../dialogue-core/types";
import type { SessionContext } from "../../cbt/sessionContext";
import { orderedDownwardArrowStages } from "../../cbt/stages";
import type { UiLanguage } from "../../i18n/ui";
import { decideDownwardArrowNextStep } from "./flow";
import { getDownwardArrowMissingFields } from "./missingFields";
import { buildDownwardArrowQuestion } from "./questions";
import { extractDownwardArrowPatch } from "./runtime";
import type { CbtDownwardArrowContext } from "./types";

type DAStageId =
  | "DA_THOUGHT_PICK"
  | "DA_ARROW"
  | "DA_CANDIDATE_BELIEF"
  | "DA_BELIEF_LEVEL"
  | "DA_CONFIRM";

function daStageLabel(stageId: DAStageId): Record<UiLanguage, string> {
  const labels: Record<DAStageId, Record<UiLanguage, string>> = {
    DA_THOUGHT_PICK: { ru: "Выбор мысли", en: "Pick thought" },
    DA_ARROW: { ru: "Стрелка вниз", en: "Downward arrow" },
    DA_CANDIDATE_BELIEF: { ru: "Кандидат убеждения", en: "Candidate belief" },
    DA_BELIEF_LEVEL: { ru: "Уровень убеждения", en: "Belief level" },
    DA_CONFIRM: { ru: "Подтверждение", en: "Confirm" },
  };
  return labels[stageId];
}

const downwardArrowStages: DialogueStageDefinition<CbtDownwardArrowContext>[] = [
  ...orderedDownwardArrowStages
    .filter((s) => s !== "END")
    .map((stageId) => ({
      id: stageId,
      label: daStageLabel(stageId as DAStageId),
      question: daStageLabel(stageId as DAStageId),
    })),
];

export const downwardArrowDefinition: DialogueDefinition<CbtDownwardArrowContext> = {
  id: "downward-arrow",
  version: 1,
  title: "Downward Arrow",
  stages: downwardArrowStages,
  orderedStages: orderedDownwardArrowStages,
  createInitialContext() {
    return {
      steps: [],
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
    return getDownwardArrowMissingFields(
      params.state as unknown as SessionContext,
      params.stageId,
    );
  },
  buildQuestion(params) {
    return buildDownwardArrowQuestion(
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
    return Boolean(thoughtRecord?.thoughts?.length);
  },
  placeholderMessage(language) {
    return language === "en"
      ? "You need at least one thought to explore with the downward arrow technique. Complete the thought record first."
      : "Для «Стрелки вниз» нужна хотя бы одна мысль. Сначала заполните протокол мыслей.";
  },
  createInitialLegacySessionContext() {
    throw new Error("Use prepareDownwardArrowContext() to start this dialogue.");
  },
  extractLegacySessionPatch({ sessionContext, message }) {
    const patch = extractDownwardArrowPatch(sessionContext, message);
    return patch as Partial<SessionContext>;
  },
  mergeLegacySessionContext({ current, localPatched }) {
    return { ...current, ...localPatched } as SessionContext;
  },
  getLegacyMissingFields(sessionContext, stageId) {
    return getDownwardArrowMissingFields(sessionContext, stageId);
  },
  buildLegacyQuestion(_sessionContext, stageId, _missingFields, language) {
    return buildDownwardArrowQuestion(
      _sessionContext,
      stageId,
      language,
    );
  },
  decideLegacyNextStep(sessionContext, language) {
    return decideDownwardArrowNextStep(sessionContext, language);
  },
};
