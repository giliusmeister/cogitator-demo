export type SessionStage =
  | "START"
  | "CONSENT_AND_FRAME"
  | "CURRENT_STATE"
  | "MAIN_COMPLAINT"
  | "EPISODE_SELECTION"
  | "CBT_SITUATION"
  | "CBT_THOUGHT"
  | "CBT_EMOTION"
  | "CBT_BODY"
  | "CBT_BEHAVIOR"
  | "CBT_CONSEQUENCES"
  | "RISK_SCREENING"
  | "GOALS"
  | "EXPECTATIONS"
  | "AGENDA"
  | "SUMMARY_FOR_THERAPIST"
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
  | "EMOTION_RECHECK"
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
  | "BELIEF_HOMEWORK"
  | "END";

export const orderedThoughtRecordStages: SessionStage[] = [
  "START",
  "CONSENT_AND_FRAME",
  "MAIN_COMPLAINT",
  "EPISODE_SELECTION",
  "CBT_SITUATION",
  "CBT_THOUGHT",
  "CBT_EMOTION",
  "CBT_BODY",
  "CBT_BEHAVIOR",
  "CBT_CONSEQUENCES",
  "RISK_SCREENING",
  "GOALS",
  "EXPECTATIONS",
  "AGENDA",
  "SUMMARY_FOR_THERAPIST",
  "END",
];

export const orderedCognitiveEvaluationStages: SessionStage[] = [
  "THOUGHT_PICK",
  "BELIEF_BEFORE",
  "EVIDENCE_FOR",
  "EVIDENCE_AGAINST",
  "ALTERNATIVE_EXPLANATIONS",
  "DISTANCING",
  "USEFULNESS_CHECK",
  "ADAPTIVE_THOUGHT",
  "BELIEF_ADAPTIVE",
  "BELIEF_AFTER",
  "EMOTION_RECHECK",
  "END",
];

export const orderedBeliefWorkStages: SessionStage[] = [
  "BELIEF_WORK_THOUGHT_PICK",
  "DOWNWARD_ARROW",
  "BELIEF_TEXT",
  "BELIEF_TYPE",
  "BELIEF_CONFIDENCE_BEFORE",
  "BELIEF_EVIDENCE_FOR",
  "BELIEF_EVIDENCE_AGAINST",
  "BELIEF_ALTERNATIVES",
  "BELIEF_ADVANTAGES",
  "BELIEF_DISADVANTAGES",
  "ADAPTIVE_BELIEF",
  "ADAPTIVE_BELIEF_CONFIDENCE",
  "BELIEF_CONFIDENCE_AFTER",
  "BELIEF_HOMEWORK",
  "END",
];

export const orderedStages = orderedThoughtRecordStages;

export const stageLabels: Record<SessionStage, string> = {
  START: "Старт",
  CONSENT_AND_FRAME: "Рамка",
  CURRENT_STATE: "Текущее состояние",
  MAIN_COMPLAINT: "Основной запрос",
  EPISODE_SELECTION: "Выбор эпизода",
  CBT_SITUATION: "Ситуация",
  CBT_THOUGHT: "Мысли",
  CBT_EMOTION: "Эмоции",
  CBT_BODY: "Телесные реакции",
  CBT_BEHAVIOR: "Поведение",
  CBT_CONSEQUENCES: "Последствия",
  RISK_SCREENING: "Риски",
  GOALS: "Цели",
  EXPECTATIONS: "Ожидания",
  AGENDA: "Повестка",
  SUMMARY_FOR_THERAPIST: "Протокол",
  THOUGHT_PICK: "Выбор мысли",
  BELIEF_BEFORE: "Доверие до",
  EVIDENCE_FOR: "Доказательства за",
  EVIDENCE_AGAINST: "Доказательства против",
  ALTERNATIVE_EXPLANATIONS: "Альтернативы",
  DISTANCING: "Дистанцирование",
  USEFULNESS_CHECK: "Полезность мысли",
  ADAPTIVE_THOUGHT: "Адаптивная мысль",
  BELIEF_ADAPTIVE: "Доверие к новой мысли",
  BELIEF_AFTER: "Доверие к исходной после",
  EMOTION_RECHECK: "Изменение эмоций",
  BELIEF_WORK_THOUGHT_PICK: "Выбор мысли для убеждения",
  DOWNWARD_ARROW: "Стрелка вниз",
  BELIEF_TEXT: "Формулировка убеждения",
  BELIEF_TYPE: "Тип убеждения",
  BELIEF_CONFIDENCE_BEFORE: "Доверие к убеждению до",
  BELIEF_EVIDENCE_FOR: "Доказательства за убеждение",
  BELIEF_EVIDENCE_AGAINST: "Доказательства против убеждения",
  BELIEF_ALTERNATIVES: "Альтернативы убеждению",
  BELIEF_ADVANTAGES: "Последствия сохранения",
  BELIEF_DISADVANTAGES: "Последствия изменения",
  ADAPTIVE_BELIEF: "Новое убеждение",
  ADAPTIVE_BELIEF_CONFIDENCE: "Доверие к новому убеждению",
  BELIEF_CONFIDENCE_AFTER: "Доверие к старому убеждению после",
  BELIEF_HOMEWORK: "Домашнее задание",
  END: "Завершение",
};
