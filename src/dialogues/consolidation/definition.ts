import type {
  DialogueDefinition,
  DialogueStageDefinition,
} from "../../dialogue-core/types";
import type { SessionContext } from "../../cbt/sessionContext";
import { orderedConsolidationStages } from "../../cbt/stages";
import type { UiLanguage } from "../../i18n/ui";
import { decideConsolidationNextStep } from "./flow";
import { getConsolidationMissingFields } from "./missingFields";
import { buildConsolidationQuestion } from "./questions";
import { extractConsolidationPatch } from "./runtime";
import type { CbtConsolidationContext } from "./types";

type CSStageId =
  | "CS_SKILLS"
  | "CS_STRATEGIES"
  | "CS_PATTERNS"
  | "CS_PRACTICE_TASKS"
  | "CS_BARRIERS";

function csStageLabel(stageId: CSStageId): Record<UiLanguage, string> {
  const labels: Record<CSStageId, Record<UiLanguage, string>> = {
    CS_SKILLS: { ru: "Освоенные навыки", en: "Learned skills" },
    CS_STRATEGIES: { ru: "Полезные стратегии", en: "Helpful strategies" },
    CS_PATTERNS: { ru: "Повторяющиеся паттерны", en: "Repeated patterns" },
    CS_PRACTICE_TASKS: { ru: "Задания для практики", en: "Practice tasks" },
    CS_BARRIERS: { ru: "Препятствия", en: "Barriers" },
  };
  return labels[stageId];
}

const consolidationStages: DialogueStageDefinition<CbtConsolidationContext>[] = [
  ...orderedConsolidationStages
    .filter((s) => s !== "END")
    .map((stageId) => ({
      id: stageId,
      label: csStageLabel(stageId as CSStageId),
      question: csStageLabel(stageId as CSStageId),
    })),
];

export const consolidationDefinition: DialogueDefinition<CbtConsolidationContext> = {
  id: "consolidation",
  version: 1,
  title: "Consolidation",
  stages: consolidationStages,
  orderedStages: orderedConsolidationStages,
  createInitialContext() {
    return {
      learnedSkills: [],
      helpfulStrategies: [],
      repeatedPatterns: [],
      practiceTasks: [],
      barriers: [],
      barrierPlans: [],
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
    return getConsolidationMissingFields(
      params.state as unknown as SessionContext,
      params.stageId,
    );
  },
  buildQuestion(params) {
    return buildConsolidationQuestion(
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
    const thoughtReviews = sessionContext.caseDataV3.reviews?.length ?? 0;
    const adaptiveThoughts = sessionContext.caseDataV3.adaptiveThoughts?.length ?? 0;
    const beliefs = sessionContext.caseDataV3.beliefs?.length ?? 0;
    return thoughtReviews > 0 || adaptiveThoughts > 0 || beliefs > 0;
  },
  placeholderMessage(language) {
    return language === "en"
      ? "Complete at least one cognitive evaluation or belief work session before consolidation."
      : "Сначала завершите хотя бы одну сессию оценки мыслей или работы с убеждениями.";
  },
  createInitialLegacySessionContext() {
    throw new Error("Use prepareConsolidationContext() to start this dialogue.");
  },
  extractLegacySessionPatch({ sessionContext, message }) {
    const patch = extractConsolidationPatch(sessionContext, message);
    return patch as Partial<SessionContext>;
  },
  mergeLegacySessionContext({ current, localPatched }) {
    return { ...current, ...localPatched } as SessionContext;
  },
  getLegacyMissingFields(sessionContext, stageId) {
    return getConsolidationMissingFields(sessionContext, stageId);
  },
  buildLegacyQuestion(_sessionContext, stageId, _missingFields, language) {
    return buildConsolidationQuestion(
      _sessionContext,
      stageId,
      language,
    );
  },
  decideLegacyNextStep(sessionContext, language) {
    return decideConsolidationNextStep(sessionContext, language);
  },
};
