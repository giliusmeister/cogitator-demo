import type { SessionStage } from "../../cbt/stages";
import type { UiLanguage } from "../../i18n/ui";

export const downwardArrowQuestionsByLanguage: Record<
  UiLanguage,
  Partial<Record<SessionStage, string>>
> = {
  ru: {
    DA_THOUGHT_PICK: "Какую автоматическую мысль вы хотите исследовать методом «Стрелка вниз»?",
    DA_ARROW: "Если это правда — что это значит для вас? Что это говорит о вас как о человеке? Что это значит для будущего? Как отреагируют другие?",
    DA_CANDIDATE_BELIEF: "Какое убеждение о себе вы обнаружили в конце? Запишите его одним предложением.",
    DA_BELIEF_LEVEL: "Это глубинное убеждение (я плохой), промежуточное (я должен быть идеальным) или вы не уверены?",
    DA_CONFIRM: "Вы согласны с тем, что это убеждение действительно влияет на вашу жизнь?",
  },
  en: {
    DA_THOUGHT_PICK: "Which automatic thought would you like to explore with the downward arrow technique?",
    DA_ARROW: "If this is true — what does it mean about you as a person? What does it mean for the future? How would others react?",
    DA_CANDIDATE_BELIEF: "What belief about yourself did you discover at the end? Write it in one sentence.",
    DA_BELIEF_LEVEL: "Is this a core belief (I am bad), an intermediate one (I must be perfect), or are you unsure?",
    DA_CONFIRM: "Do you agree that this belief actually influences your life?",
  },
};

export function buildDownwardArrowQuestion(
  _sessionContext: unknown,
  stageId: string,
  language: UiLanguage,
): string {
  return downwardArrowQuestionsByLanguage[language][stageId as SessionStage] ?? "";
}
