import type { SessionStage } from "../../cbt/stages";
import type { UiLanguage } from "../../i18n/ui";

export const behavioralExperimentQuestionsByLanguage: Record<
  UiLanguage,
  Partial<Record<SessionStage, string>>
> = {
  ru: {
    BE_THOUGHT_PICK: "Какую автоматическую мысль или убеждение вы хотите проверить поведенческим экспериментом?",
    BE_PREDICTION: "Что, по-вашему, произойдет, если вы выполните это действие?",
    BE_PREDICTION_PROBABILITY: "Насколько вероятно (0-100%), что ваше предсказание сбудется?",
    BE_PLANNED_ACTION: "Что конкретно вы планируете сделать?",
    BE_CONDITIONS: "При каких условиях вы будете проводить эксперимент?",
    BE_SAFETY_LIMITS: "Какие границы безопасности вам важно установить?",
    BE_PLANNED_DATE: "Когда вы планируете это сделать?",
    BE_PLAN_REVIEW: "Давайте проверим план: у вас есть конкретное действие, проверяемое предсказание и границы безопасности. Всё верно?",
    BE_OBSERVED_RESULT: "Что произошло на самом деле?",
    BE_ACTUAL_OUTCOME_PROBABILITY: "Насколько вероятно (0-100%) это событие теперь?",
    BE_LEARNING: "Что вы из этого извлекли?",
    BE_BELIEF_AFTER: "Как изменилось ваше доверие к исходной мысли/убеждению после эксперимента (0-100)?",
  },
  en: {
    BE_THOUGHT_PICK: "Which automatic thought or belief would you like to test with a behavioral experiment?",
    BE_PREDICTION: "What do you think will happen if you do this action?",
    BE_PREDICTION_PROBABILITY: "How likely (0-100%) do you think your prediction will come true?",
    BE_PLANNED_ACTION: "What specifically do you plan to do?",
    BE_CONDITIONS: "Under what conditions will you conduct the experiment?",
    BE_SAFETY_LIMITS: "What safety limits would you like to set?",
    BE_PLANNED_DATE: "When do you plan to do this?",
    BE_PLAN_REVIEW: "Let's review the plan: you have a specific action, a testable prediction, and safety limits. Is everything correct?",
    BE_OBSERVED_RESULT: "What actually happened?",
    BE_ACTUAL_OUTCOME_PROBABILITY: "How likely (0-100%) is this outcome now?",
    BE_LEARNING: "What did you learn from this?",
    BE_BELIEF_AFTER: "How did your confidence in the original thought/belief change after the experiment (0-100)?",
  },
};

export function buildBehavioralExperimentQuestion(
  _sessionContext: unknown,
  stageId: string,
  language: UiLanguage,
): string {
  return behavioralExperimentQuestionsByLanguage[language][stageId as SessionStage] ?? "";
}
