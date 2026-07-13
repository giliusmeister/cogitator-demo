# TODO

`ROADMAP.md` хранит долгосрочную архитектурную карту проекта.

## Done (2026-07-12)

- [P1] Server security: fail-closed auth, rate limiting (10/min/user), provider/model allowlist, CORS locked, input validation, 256kb body limit
- [P1] Test runner isolated: server tests run from server/ with its own deps, root vitest only frontend
- [P2] Thought markers expanded: negative self-evaluations, universal negatives, social patterns, English equivalents
- [P2] Name parsing hardened: 3-tier extraction with common-word blacklist, removed unsafe fallback, EN "I'm NAME" pattern
- [P2] EN progressive thought clarification fixed — 5 adaptive angles both languages
- [P2] Bilingual gaps fixed — uiCopy keys, error messages, inline ternaries centralized
- [P1] Bundle split: manualChunks — app 968KB → 402KB, firebase separated
- [P1] Snapshot restore performance: useMemo on summary computations, removed double JSON round-trip
- Slot-based intake: SlotState model, slot classifier, slot question selector, extractSlotStateUpdate
- Normalization module: `src/normalizer/` with body, behavior, consequence, thought classifiers
- caseDataV3 as single source of truth: risks, expectations, currentState, agendaItems
- Firebase snapshot pipeline: sync in crisis path and restoreSession, round-trip tests
- Regression tests: 21 scenarios including emotion-first, body-first, mixed, thought recovery
- Production deploy: Nginx serves dist/ with HTTPS, basic auth, Node backend for /api/ and /health
- README updated: COS philosophy, slot-based architecture, project structure

## Known issues

~~[P2] `extractPrimaryThought()` may incorrectly split on "почувствовал" inside thought text.~~ ✅ Fixed — only splits when thought part has 3+ words.

~~[P2] `normalizeSentence()` at CBT_BODY and CBT_BEHAVIOR stages stores the full message~~ ✅ Minor — CBT_BODY already uses extractBodyReactions(). Behavior raw storage is by design.

~~[P2] No Firestore document size guard.~~ ✅ Fixed — warns when document exceeds 1 MB before setDoc.

[P3] CLI for reading Firebase sessions: search by uid/email, export to .json and .md.
Currently requires direct Firestore queries or manual JSON inspection.

[P3] Show rawStatements transformation in debug/summary — how raw phrases become
canonical slots with provenance and confidence.

[P3] Add regression tests for cognitive-evaluation and belief-work protocols.

~~[P3] Code-split the 968 KB JS bundle — use dynamic imports for non-critical routes.~~

## Now

- Проверить на живых прогонах, что `CBT_EMOTION` больше не зацикливается
- Прогнать 3 реальных сценария: мысль названа, мысль не названа, эмоция описательно
- Зафиксировать какие сценарии покрыты regression tests, а каких не хватает

## This week

- ~~Firebase CLI для чтения сессий: поиск по uid/email, экспорт~~ ✅ Done: `server/src/cli.ts` — list/get/export/search
- Показать в debug преобразование rawStatements → canonical slots
- ~~Составить карту тестового покрытия: thought-record, cognitive-evaluation, belief-work, summary~~ ✅ Done: test coverage table in README

## Product / engineering (remaining)

- ~~Добавить тесты для cognitive-evaluation и belief-work~~ ✅ Already covered (7 + 20 tests)
- Добавить regression tests на переходы между протоколами
- Подготовить дизайн-документ для границы rule-based vs AI fallback
- Собрать корпус реальных ответов с обезличенными кейсами
- Phase B3: ~~Stage scoping — SessionStage per protocol, store tracks activeProtocol + protocolStage~~ ✅ Done: orderedStages on definitions, auto inferWorkflowStep from registry
- Phase B4: ~~Protocol router — after each protocol completes, suggest next protocols based on case state~~ ✅ Done: suggestNextProtocols + UI in WorkflowStepMenu
- Phase C: New protocols — Behavioral Experiment, Downward Arrow, Belief Evaluation, Consolidation, Maintenance


После перехода первого этапа на слотовую модель новые этапы лучше добавлять не как ещё пять больших линейных сценариев, а как независимые протоколы, работающие поверх общей модели случая.

1. Сначала зафиксировать общий контракт этапа

Каждый этап должен иметь одинаковую внешнюю структуру:

interface ProtocolDefinition {
  id: ProtocolId;
  version: number;

  canStart(context: CaseContext): StartDecision;
  initialize(context: CaseContext): ProtocolRuntime;
  processMessage(
    message: string,
    context: CaseContext,
    runtime: ProtocolRuntime
  ): ProtocolResult;

  isComplete(
    context: CaseContext,
    runtime: ProtocolRuntime
  ): CompletionDecision;

  buildSummary(context: CaseContext): ProtocolSummary;
}

То есть протокол должен самостоятельно отвечать:

можно ли его сейчас запускать;
какие данные ему нужны;
какие слоты уже заполнены;
какой вопрос задать дальше;
когда остановиться;
что сохранить в клинические данные;
что оставить только в runtime.

Это позволит не связывать этапы жёсткой последовательностью.

2. Не делать шесть обязательных последовательных этапов

Лучше различать:

Базовый маршрут
1. Thought Record
2. Cognitive Evaluation
3. Belief Work
4. Behavioral Experiment
5. Consolidation
6. Maintenance
Фактический маршрут клиента
Thought Record
→ Behavioral Experiment
→ Cognitive Evaluation
→ новый Thought Record
→ Downward Arrow

Например, если автоматическая мысль не найдена, этап 2 может быть недоступен, но можно:

продолжить наблюдение;
провести эксперимент с поведением;
собрать ещё один эпизод;
вернуться к мысли позднее.

Следовательно, этапы лучше считать модулями, а не страницами мастера.

3. Для каждого этапа определить собственные слоты
Этап 2. Оценка автоматической мысли

Минимальные слоты:

type CognitiveEvaluationSlots = {
  sourceThoughtId?: string;

  beliefBefore?: number;

  evidenceFor?: string[];
  evidenceAgainst?: string[];
  alternativeExplanations?: string[];

  distancingAnswer?: string;
  usefulness?: "helps" | "hinders" | "mixed" | "unknown";

  adaptiveThought?: string;
  adaptiveBelief?: number;
  beliefAfter?: number;

  emotionRecheck?: EmotionRating[];
};

Не все слоты должны быть обязательными.

Для завершения обычно достаточно:

sourceThoughtId
beliefBefore
хотя бы один блок переоценки
adaptiveThought
beliefAfter

distancing, usefulness и альтернативные объяснения могут быть факультативными ветками.

Важное правило

Не запускать этап 2 для строки, которая:

является ситуацией;
является эмоцией;
представляет собой телесную реакцию;
отмечена как гипотеза терапевта, но не подтверждена клиентом.
Этап 3. Работа с убеждениями

Здесь лучше разделить два протокола:

DownwardArrow
BeliefEvaluation

Не обязательно объединять их в одну длинную сессию.

Слоты «Стрелки вниз»
type DownwardArrowSlots = {
  sourceEntityId?: string;
  sourceEntityType?: "automaticThought" | "adaptiveThought" | "belief";

  steps: Array<{
    id: string;
    questionType:
      | "if_true_then"
      | "meaning"
      | "worst_part"
      | "self_meaning"
      | "world_meaning"
      | "other_people_meaning";
    question: string;
    answer: string;
  }>;

  candidateBeliefs?: BeliefCandidate[];
  selectedBeliefId?: string;

  stopReason?:
    | "belief_identified"
    | "repetition"
    | "strong_emotional_activation"
    | "client_declined"
    | "insufficient_access";
};
Кандидат убеждения
type BeliefCandidate = {
  id: string;
  text: string;
  level: "intermediate" | "core" | "uncertain";
  source: "client" | "joint_formulation" | "therapist_hypothesis";
  confirmedByClient: boolean;
};

Это особенно важно: модель не должна автоматически объявлять любую общую негативную фразу глубинным убеждением.

Слоты оценки убеждения
type BeliefEvaluationSlots = {
  sourceBeliefId?: string;
  confidenceBefore?: number;

  evidenceFor?: string[];
  evidenceAgainst?: string[];
  exceptions?: string[];
  alternativeViews?: string[];

  shortTermAdvantages?: string[];
  shortTermDisadvantages?: string[];
  longTermConsequences?: string[];

  referencePeople?: string[];
  rolePlaySummary?: string;

  adaptiveBelief?: string;
  adaptiveBeliefConfidence?: number;
  originalBeliefAfter?: number;
};
Этап 4. Поведенческий эксперимент

Его желательно сделать одним из самых формализованных этапов.

type BehavioralExperimentSlots = {
  targetEntityId?: string;
  targetEntityType?: "automaticThought" | "belief" | "prediction";

  prediction?: string;
  predictionProbability?: number;

  plannedAction?: string;
  conditions?: string;
  safetyLimits?: string[];
  safetyBehaviorsToReduce?: string[];

  plannedDate?: string;

  completed?: boolean;
  observedResult?: string;
  actualOutcomeProbability?: number;
  learning?: string;

  beliefBefore?: number;
  beliefAfter?: number;
};

Обязательно разделить:

план эксперимента
и
результат эксперимента

Они могут быть заполнены в разных сессиях.

Не следует считать обычный совет вроде «попробуйте больше отдыхать» экспериментом. Нужны:

проверяемое предположение;
конкретное действие;
ожидаемый результат;
наблюдаемый итог;
вывод.
Этап 5. Закрепление и перенос навыков

Я бы не называл его сразу Schema Work, если проект заявлен как базовая КПТ. Работа с ранними воспоминаниями и схемами может стать отдельным расширенным модулем.

Для базового этапа 5 лучше:

Consolidation / Skills Generalization

Слоты:

type ConsolidationSlots = {
  learnedSkills?: string[];
  helpfulStrategies?: string[];
  repeatedPatterns?: string[];

  successfulEpisodes?: string[];
  difficultEpisodes?: string[];

  adaptiveThoughtsToKeep?: string[];
  adaptiveBeliefsToKeep?: string[];

  nextPracticeTasks?: PracticeTask[];
  barriers?: string[];
  barrierPlans?: string[];
};

Цель — понять, что клиент уже умеет применять самостоятельно.

Этап 6. Профилактика возврата проблем
type MaintenanceSlots = {
  progressSummary?: string;

  earlyWarningSigns?: string[];
  commonTriggers?: string[];

  oldResponses?: string[];
  preferredResponses?: string[];

  copingPlan?: Array<{
    trigger: string;
    action: string;
    support?: string;
  }>;

  supportResources?: string[];
  reviewSchedule?: string;
};

Здесь не нужно обещать отсутствие будущих эмоциональных реакций. Цель — быстрее распознавать их и применять освоенные навыки.

4. Ввести общий движок слотов

Для всех этапов полезна единая модель состояния:

type SlotStatus =
  | "empty"
  | "candidate"
  | "confirmed"
  | "declined"
  | "not_applicable"
  | "needs_clarification";

interface Slot<T> {
  value?: T;
  status: SlotStatus;
  source?: "client" | "inferred" | "joint";
  confidence?: number;
  updatedAt?: string;
  sourceMessageIds?: string[];
}

Пример:

{
  "automaticThought": {
    "value": "Я должна всё успеть",
    "status": "candidate",
    "source": "joint",
    "confidence": 0.65
  }
}

После подтверждения клиентом:

{
  "automaticThought": {
    "value": "Я должна всё успеть",
    "status": "confirmed",
    "source": "client",
    "confidence": 1
  }
}

Такой контракт можно применять ко всем новым протоколам.

5. Отделить клинические данные от состояния диалога

В постоянные данные:

thoughtRecords
reviews
beliefs
downwardArrows
behavioralExperiments
metrics

В runtime:

текущий слот
число попыток уточнения
последний тип вопроса
предложенные варианты
кандидаты, ещё не подтверждённые клиентом
причина паузы

Например:

{
  "runtime": {
    "activeProtocol": "DownwardArrow",
    "protocolVersion": 1,
    "activeEntityId": "DA1",
    "pendingSlot": "beliefCandidate",
    "attemptsBySlot": {
      "beliefCandidate": 2
    },
    "lastPromptStrategy": "self_meaning"
  }
}

После завершения runtime можно удалить, а клиническую запись сохранить.

6. Добавить маршрутизатор протоколов

После завершения каждого этапа система должна не автоматически идти к следующему номеру, а формировать варианты:

type ProtocolRecommendation = {
  protocol: ProtocolId;
  reason: string;
  priority: number;
  prerequisitesMet: boolean;
};

Пример после первого этапа:

[
  {
    "protocol": "CognitiveEvaluation",
    "reason": "Выделена конкретная автоматическая мысль с доверием 70%",
    "priority": 90,
    "prerequisitesMet": true
  },
  {
    "protocol": "ThoughtObservation",
    "reason": "Автоматическая мысль пока определена неуверенно",
    "priority": 60,
    "prerequisitesMet": true
  }
]

Пример после оценки мысли:

[
  {
    "protocol": "DownwardArrow",
    "reason": "В нескольких эпизодах повторяется тема собственной несостоятельности",
    "priority": 80,
    "prerequisitesMet": true
  },
  {
    "protocol": "BehavioralExperiment",
    "reason": "Сформулировано проверяемое предположение",
    "priority": 75,
    "prerequisitesMet": true
  }
]
7. Добавлять этапы вертикальными срезами

Не стоит сначала проектировать все структуры, потом все промпты, затем весь интерфейс.

Лучше порядок:

Срез 1: этап 2 полностью
контракт;
слоты;
диалог;
сохранение;
резюме;
тестовые прогоны;
миграция старых данных.
Срез 2: Downward Arrow

Только выявление убеждения, без его изменения.

Срез 3: Belief Evaluation

Работа с уже сохранённым убеждением.

Срез 4: Behavioral Experiment

Сначала планирование, затем отдельный сценарий получения результатов.

После этого уже станет видно, как правильно устроить этапы 5–6.

8. Набор обязательных тестовых прогонов для каждого этапа

Для каждого протокола я бы подготовил минимум такие сценарии:

Идеальный ответ: клиент сразу даёт нужные данные.
Клиент отвечает данными другого типа.
В одном сообщении содержится несколько слотов.
Клиент не знает ответа.
Клиент отказывается отвечать.
Ответ противоречит ранее сохранённым данным.
Клиент изменяет формулировку.
Модель предлагает гипотезу, клиент её отвергает.
Возникает сильная эмоциональная реакция.
Обнаруживается риск — текущий протокол приостанавливается.
Сессия прерывается и продолжается позднее.
Два протокола работают с одной сущностью.
Русский ответ в английском интерфейсе и наоборот.
Смешанный язык в одном сообщении.
Стоп-слово является частью нормальной фразы и не должно останавливать протокол.
Рекомендуемый порядок реализации

С учётом уже готового первого этапа:

1. ~~Cognitive Evaluation~~ ✅
2. ~~Downward Arrow~~ ✅
3. ~~Belief Evaluation~~ (part of belief-work)
4. ~~Behavioral Experiment~~ ✅ 
5. ~~Consolidation~~ ✅
6. Maintenance

### Phase D ✅

- ~~D1: Generic slot engine~~ ✅ `src/cbt/slotEngine.ts` — Slot<T> с status tracking
- ~~D2: Runtime vs clinical separation~~ ✅ `protocolRuntime` в SessionContext.runtime
- ~~D3: Protocol recommendation engine~~ ✅ `src/workflow/protocolRecommendations.ts`

Но в данных лучше не кодировать номера этапов как обязательный маршрут. Используйте стабильные идентификаторы протоколов:

type ProtocolId =
  | "ThoughtRecord"
  | "CognitiveEvaluation"
  | "DownwardArrow"
  | "BeliefEvaluation"
  | "BehavioralExperiment"
  | "Consolidation"
  | "Maintenance";

Так вы сохраните понятную учебную последовательность из шести блоков, но продукт сможет выбирать подходящую технику по фактическому состоянию клиента.
