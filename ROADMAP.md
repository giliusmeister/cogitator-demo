# ROADMAP

## Purpose

Этот документ описывает долгосрочную эволюцию проекта.

`TODO.md` отвечает на вопрос: "что делаем в ближайшие дни".

`ROADMAP.md` отвечает на вопрос: "во что превращается система, какими фазами и где граница между rule-based логикой и AI".

Главная продуктовая цель первого этапа:

> Помочь человеку максимально подробно восстановить эпизод и отделить друг от друга событие, мысли, эмоции, телесные реакции, поведение и последствия настолько, насколько это сейчас возможно.

Это означает:

- отсутствие автоматической мысли не считается ошибкой
- сырой материал не теряется
- система должна быть устойчивой к реальным, неидеальным ответам

## Current state

Сейчас проект уже умеет:

- собирать basic CBT intake
- хранить итог в `caseDataV3`
- фиксировать `thoughtStatus` и `rawStatements`
- сохранять и читать сессии через Firebase
- выводить часть внутренних артефактов в UI

В тестировании уже есть первый устойчивый контур:

- unit tests на нормализацию и intake-runtime
- dialogue regression tests на целые прогоны первого этапа
- первые сценарии на `thought reported`, `thought deferred`, `emotion-first`, `mixed-slot replies`

Но архитектурно система пока еще в переходном состоянии:

- intake во многом stage-based, а не truly slot-based
- нормализация эмоций и состояний все еще локальна и эвристична
- rule-based logic и AI extraction пока не разведены как отдельные слои
- нет полного regression coverage на все этапы workflow
- нет нормального evaluation loop на живых кейсах

## North Star

Проект движется к программному комплексу интерпретации естественного языка в CBT-контексте.

Не к "чату с вопросами", а к системе, которая:

- собирает эпизод из свободного рассказа
- хранит наблюдения разного уровня надежности
- отличает наблюдаемое от интерпретации и гипотезы
- умеет задавать адаптивные вопросы в зависимости от того, что уже удалось собрать
- использует AI как помощник, а не как единственную точку отказа

## Principles

### 1. Structure over fluency

Красивый текст менее важен, чем правильная структуризация эпизода.

### 2. Raw material must survive

Фразы вроде `бегу как белка в колесе` нельзя терять даже тогда, когда они не стали канонической мыслью или эмоцией.

### 3. Uncertainty is first-class

Система должна явно хранить:

- что сказал пользователь напрямую
- что было выведено по эвристике
- что является гипотезой
- что пока не удалось классифицировать

### 4. Slot completeness is more important than question order

Важно не то, в каком порядке человек ответил, а то, что мы уже смогли восстановить по эпизоду.

### 5. AI is fallback, not foundation

AI нужен:

- для неоднозначных случаев
- для переформулировки
- для мягкой гипотезы
- для расширенной классификации

Но базовая устойчивость системы должна опираться на локальную структуру и правила.

## Target architecture

### Layer 1. Intake engine

Отвечает за:

- текущее состояние диалога
- собранные слоты эпизода
- выбор следующего вопроса
- управление пропусками, defer и возвратом к сложным местам

Основная единица здесь:

- не "текущий этап"
- а "текущее состояние эпизода"

### Layer 2. Normalization

Отвечает за:

- нормализацию эмоций
- нормализацию аффективных состояний
- распознавание метафор
- распознавание thought-like / state-like / interpretation-like фраз
- языковую канонизацию для `ru` и `en`

Это должен быть отдельный модуль, а не логика, размазанная по runtime.

### Layer 3. Interpretation

Отвечает за:

- переход от сырого материала к гипотезам
- мягкие предположения о мысли, значении, убеждении
- маркировку confidence / provenance

Именно здесь AI может использоваться особенно полезно.

### Layer 4. Persistence and inspection

Отвечает за:

- сохранение полного состояния
- воспроизводимость прогонов
- экспорт кейсов
- debug and observability
- чтение исторических сессий для анализа ошибок

### Layer 5. Evaluation loop

Отвечает за:

- корпус живых кейсов
- регрессионные сценарии
- stage-by-stage regression coverage
- ручную проверку сложных фраз
- замеры точности нормализации
- накопление списка трудных формулировок

## Data model direction

### Episode slots

Минимальный целевой набор:

- `situation`
- `thought`
- `emotion`
- `body`
- `behavior`
- `consequences`

Но с заполнением в любом порядке.

### Raw statements

Нужна устойчивая сущность вроде:

- `rawStatements[]`

Каждый элемент хранит:

- текст
- тип
- источник
- confidence
- связь с эпизодом

### Confidence / provenance

Нужен единый vocab:

- `reported`
- `observed`
- `inferred`
- `hypothesis`
- `unknown`

Это пригодится и для runtime, и для summary, и для последующей аналитики.

## Phases

## Phase 1. Stabilize intake

Цель:

- intake не ломается на реальных ответах
- мысль не обязательна для завершения первого прохода
- цикл вопросов не застревает на одном field-type

Признаки готовности:

- есть `thoughtStatus`
- есть `rawStatements`
- есть adaptive prompts хотя бы для thought/emotion
- есть 5-10 регрессионных сценариев

## Phase 2. Build normalization module

Цель:

- вынести эмоции, состояния, метафоры и thought-like phrases в отдельный слой

Признаки готовности:

- отдельный normalizer module
- отдельные словари/концептуальные карты для `ru` и `en`
- регрессионные кейсы на русские словоформы и описательные состояния

## Phase 3. Move to slot-based FSM

Цель:

- перейти от stage-first логики к slot-aware / slot-driven engine

Признаки готовности:

- следующий вопрос выбирается на основе completeness and confidence
- порядок ответов перестает быть критичным
- один и тот же эпизод можно собрать через разные входные точки

## Phase 4. Add interpretation layer

Цель:

- отделить наблюдаемое от интерпретированного и гипотетического

Признаки готовности:

- есть отдельный слой гипотез
- можно хранить candidate thought, candidate meaning, candidate belief
- AI участвует там, где rules уже не тянут

## Phase 5. Build evaluation workflow

Цель:

- развивать проект на живом корпусе, а не только по интуиции

Признаки готовности:

- есть коллекция реальных обезличенных кейсов
- есть benchmark из трудных фраз
- есть regression tests не только для intake, но и для cognitive evaluation, belief work, stage transitions и summary
- есть простой процесс: new case -> classification failure -> rule/AI update -> regression test

## Testing strategy

Тестирование здесь является частью архитектуры, а не вспомогательной активностью.

### Layer A. Unit tests

Покрывают:

- нормализацию эмоций и состояний
- выделение мысли
- body / behavior / consequences detection
- risk parsing
- patch / merge logic

### Layer B. Dialogue regression tests

Покрывают:

- целые сценарии по этапам
- типичные пользовательские ответы
- нелинейные и смешанные ответы
- позднее появление важного слота

### Layer C. Workflow regression tests

Покрывают:

- переход из intake в cognitive evaluation
- переход из cognitive evaluation в belief work
- replay / restore / session continuity
- summary generation и sync с `caseDataV3`

### Layer D. Corpus tests

Покрывают:

- реальные обезличенные кейсы из практических прогонов
- библиотеку трудных формулировок
- накопленные исторические regressions

### Coverage principle

Наша цель не "покрыть строки", а покрыть:

- этапы
- переходы
- типы ответов
- клинически значимые сбои

## Boundary between rules and AI

### Keep rule-based locally

- базовая структура эпизода
- slot completeness
- простая нормализация частых эмоций и состояний
- safety checks
- deterministic exports and persistence

### Use AI as fallback

- ambiguous classification
- alternative formulations
- thought hypothesis from raw material
- distinction between metaphor, state and belief-like statement in unclear cases
- richer summaries for therapist-facing output

### Do not delegate entirely to AI

- весь control flow первого этапа
- хранение canonical state
- критические переходы FSM
- проверку полноты и воспроизводимость структуры

## Operational workflow

Рекомендуемый ритм развития:

- каждый день один маленький bugfix или one-step improvement
- каждый день один живой кейс или один regression scenario
- каждую неделю ревизия `TODO.md`
- каждые 2-3 недели обновление `ROADMAP.md`, если меняется архитектурное понимание

## Near-term recommended work

1. Добить stability первого intake на живых кейсах
2. Вынести emotion/state normalization в отдельный модуль
3. Расширить unit/regression tests с intake на следующие этапы workflow
4. Начать постепенно собирать корпус реальных анонимизированных фраз
5. Подготовить slot-based redesign без переписывания всего проекта за один раз

## What not to do

- Не пытаться "решить весь NLP" заранее
- Не закапываться в огромные словари до появления корпуса
- Не тащить AI в каждый шаг, где хватит простого правила
- Не переписывать intake engine целиком, пока не накоплен минимум реальных сценариев
- Не смешивать product questions, normalization и persistence в одном месте

## Success criteria

Можно считать, что проект движется в правильную сторону, если:

- новые реальные кейсы чаще раскрывают lacunae, чем полностью ломают flow
- сложные ответы не теряются
- система умеет сказать "пока не знаю", не разрушая структуру
- ошибка классификации становится материалом для улучшения, а не поводом переписывать все заново
- каждый новый этап workflow со временем получает свои regression tests, а не остается "непроверенной зоной"
- развитие идет короткими итерациями, а не большими рискованными перепилами
