import type { SessionContext } from "../cbt/sessionContext";
import type { UiLanguage } from "../i18n/ui";
import { dialogueRegistry, type DialogueId } from "../dialogues";

export type ProtocolId = DialogueId;
export type WorkflowStep = ProtocolId;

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
  {
    id: "behavioral-experiment",
    label: {
      ru: "4. Поведенческий эксперимент",
      en: "4. Behavioral experiment",
    },
    description: {
      ru: "Проверка предположений через конкретное действие с наблюдением результата.",
      en: "Test predictions through specific actions with observed outcomes.",
    },
  },
  {
    id: "downward-arrow",
    label: {
      ru: "5. Стрелка вниз",
      en: "5. Downward arrow",
    },
    description: {
      ru: "Выявление глубинных убеждений через каскадные вопросы.",
      en: "Identify core beliefs through cascading questions.",
    },
  },
  {
    id: "consolidation",
    label: {
      ru: "6. Закрепление навыков",
      en: "6. Skills consolidation",
    },
    description: {
      ru: "Подведение итогов: что освоено, какие стратегии работают, план практики.",
      en: "Summarize: learned skills, working strategies, practice plan.",
    },
  },
];

export function isThoughtRecordReady(sessionContext: SessionContext) {
  return dialogueRegistry["thought-record"].isReady?.(sessionContext) ?? false;
}

export function isCognitiveEvaluationReady(sessionContext: SessionContext) {
  return dialogueRegistry["cognitive-evaluation"].isReady?.(sessionContext) ?? false;
}

export function isBeliefWorkReady(sessionContext: SessionContext) {
  return dialogueRegistry["belief-work"].isReady?.(sessionContext) ?? false;
}

export function isBehavioralExperimentReady(sessionContext: SessionContext) {
  return dialogueRegistry["behavioral-experiment"].isReady?.(sessionContext) ?? false;
}

export function isDownwardArrowReady(sessionContext: SessionContext) {
  return dialogueRegistry["downward-arrow"].isReady?.(sessionContext) ?? false;
}

export function isConsolidationReady(sessionContext: SessionContext) {
  return dialogueRegistry["consolidation"].isReady?.(sessionContext) ?? false;
}

export function buildCognitiveEvaluationPlaceholder(language: UiLanguage) {
  return dialogueRegistry["cognitive-evaluation"].placeholderMessage?.(language) ?? "";
}
