import {
  getThoughtRecordFromCase,
  listAdaptiveThoughtsFromCase,
  listBeliefsFromCase,
  listThoughtReviewsFromCase,
} from "../cbt/caseModelV3Runtime";
import type { SessionContext } from "../cbt/sessionContext";
import type { UiLanguage } from "../i18n/ui";

export type WorkflowStep = "thought-record" | "cognitive-evaluation" | "belief-work";

export interface WorkflowStepOption {
  id: WorkflowStep;
  label: Record<UiLanguage, string>;
  description: Record<UiLanguage, string>;
}

export const workflowSteps: WorkflowStepOption[] = [
  {
    id: "thought-record",
    label: {
      ru: "1. Протокол мыслей",
      en: "1. Thought record",
    },
    description: {
      ru: "Заполнение структуры ситуации, эмоций, мыслей, поведения и телесных реакций.",
      en: "Fill in the situation, emotions, thoughts, behavior, and body reactions.",
    },
  },
  {
    id: "cognitive-evaluation",
    label: {
      ru: "2. Оценка автоматической мысли",
      en: "2. Automatic thought evaluation",
    },
    description: {
      ru: "Аргументы за и против, степень доверия и когнитивные искажения.",
      en: "Evidence for and against, belief strength, and cognitive distortions.",
    },
  },
  {
    id: "belief-work",
    label: {
      ru: "3. Работа с убеждениями",
      en: "3. Belief work",
    },
    description: {
      ru: "Стрелка вниз, формулировка убеждения, новое убеждение и домашнее задание.",
      en: "Downward arrow, belief formulation, adaptive belief, and homework.",
    },
  },
];

export function isThoughtRecordReady(sessionContext: SessionContext) {
  const episode = getThoughtRecordFromCase(sessionContext);

  return Boolean(
    episode.situation &&
      episode.thoughts.length > 0 &&
      episode.emotions.length > 0 &&
      episode.bodyReactions.length > 0,
  );
}

export function isCognitiveEvaluationReady(sessionContext: SessionContext) {
  return listThoughtReviewsFromCase(sessionContext).length > 0 || listAdaptiveThoughtsFromCase(sessionContext).length > 0;
}

export function isBeliefWorkReady(sessionContext: SessionContext) {
  return listBeliefsFromCase(sessionContext).length > 0 || isCognitiveEvaluationReady(sessionContext);
}

export function buildCognitiveEvaluationPlaceholder(language: UiLanguage) {
  return language === "en"
    ? "The thought record is ready. The next step here will be automatic thought evaluation. For now, you can review the thought record on the right or restart the first scenario."
    : "Протокол мыслей уже заполнен. Следующим шагом здесь будет сценарий оценки автоматической мысли. Пока можно просмотреть протокол справа или заново пройти первый сценарий.";
}
