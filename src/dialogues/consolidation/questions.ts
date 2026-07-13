import type { SessionStage } from "../../cbt/stages";
import type { SessionContext } from "../../cbt/sessionContext";
import type { UiLanguage } from "../../i18n/ui";

export const consolidationQuestionsByLanguage: Record<
  UiLanguage,
  Partial<Record<SessionStage, string>>
> = {
  ru: {
    CS_SKILLS: "Какие навыки или техники вы освоили за время работы? Что вы теперь умеете делать лучше?",
    CS_STRATEGIES: "Какие стратегии оказались для вас наиболее полезными? Что помогает справляться с трудными ситуациями?",
    CS_PATTERNS: "Вы заметили какие-то повторяющиеся паттерны в своих реакциях? Что вы теперь замечаете раньше?",
    CS_PRACTICE_TASKS: "Какие конкретные задания вы хотели бы взять для самостоятельной практики?",
    CS_BARRIERS: "Что может помешать вам применять новые навыки? Какие препятствия вы видите?",
  },
  en: {
    CS_SKILLS: "What skills or techniques have you learned during our work? What can you do better now?",
    CS_STRATEGIES: "Which strategies have been most helpful for you? What helps you cope with difficult situations?",
    CS_PATTERNS: "Have you noticed any recurring patterns in your reactions? What do you notice earlier now?",
    CS_PRACTICE_TASKS: "What specific tasks would you like to take for independent practice?",
    CS_BARRIERS: "What might prevent you from applying new skills? What barriers do you see?",
  },
};

export function buildConsolidationQuestion(
  _sessionContext: SessionContext,
  stageId: string,
  language: UiLanguage,
): string {
  return consolidationQuestionsByLanguage[language][stageId as SessionStage] ?? "";
}
