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
  | "BE_THOUGHT_PICK"
  | "BE_PREDICTION"
  | "BE_PREDICTION_PROBABILITY"
  | "BE_PLANNED_ACTION"
  | "BE_CONDITIONS"
  | "BE_SAFETY_LIMITS"
  | "BE_PLANNED_DATE"
  | "BE_PLAN_REVIEW"
  | "BE_OBSERVED_RESULT"
  | "BE_ACTUAL_OUTCOME_PROBABILITY"
  | "BE_LEARNING"
  | "BE_BELIEF_AFTER"
  | "DA_THOUGHT_PICK"
  | "DA_ARROW"
  | "DA_CANDIDATE_BELIEF"
  | "DA_BELIEF_LEVEL"
  | "DA_CONFIRM"
  | "CS_SKILLS"
  | "CS_STRATEGIES"
  | "CS_PATTERNS"
  | "CS_PRACTICE_TASKS"
  | "CS_BARRIERS"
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

export const orderedBehavioralExperimentStages: SessionStage[] = [
  "BE_THOUGHT_PICK",
  "BE_PREDICTION",
  "BE_PREDICTION_PROBABILITY",
  "BE_PLANNED_ACTION",
  "BE_CONDITIONS",
  "BE_SAFETY_LIMITS",
  "BE_PLANNED_DATE",
  "BE_PLAN_REVIEW",
  "BE_OBSERVED_RESULT",
  "BE_ACTUAL_OUTCOME_PROBABILITY",
  "BE_LEARNING",
  "BE_BELIEF_AFTER",
  "END",
];

export const orderedDownwardArrowStages: SessionStage[] = [
  "DA_THOUGHT_PICK",
  "DA_ARROW",
  "DA_CANDIDATE_BELIEF",
  "DA_BELIEF_LEVEL",
  "DA_CONFIRM",
  "END",
];

export const orderedConsolidationStages: SessionStage[] = [
  "CS_SKILLS",
  "CS_STRATEGIES",
  "CS_PATTERNS",
  "CS_PRACTICE_TASKS",
  "CS_BARRIERS",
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
  BE_THOUGHT_PICK: "Выбор мысли/убеждения",
  BE_PREDICTION: "Предсказание",
  BE_PREDICTION_PROBABILITY: "Вероятность предсказания",
  BE_PLANNED_ACTION: "Запланированное действие",
  BE_CONDITIONS: "Условия",
  BE_SAFETY_LIMITS: "Границы безопасности",
  BE_PLANNED_DATE: "Плановая дата",
  BE_PLAN_REVIEW: "Обзор плана",
  BE_OBSERVED_RESULT: "Наблюдаемый результат",
  BE_ACTUAL_OUTCOME_PROBABILITY: "Реальная вероятность",
  BE_LEARNING: "Вывод",
  BE_BELIEF_AFTER: "Убеждение после",
  DA_THOUGHT_PICK: "Выбор мысли",
  DA_ARROW: "Стрелка вниз",
  DA_CANDIDATE_BELIEF: "Кандидат убеждения",
  DA_BELIEF_LEVEL: "Уровень убеждения",
  DA_CONFIRM: "Подтверждение",
  CS_SKILLS: "Освоенные навыки",
  CS_STRATEGIES: "Полезные стратегии",
  CS_PATTERNS: "Повторяющиеся паттерны",
  CS_PRACTICE_TASKS: "Задания для практики",
  CS_BARRIERS: "Препятствия",
  END: "Завершение",
};
