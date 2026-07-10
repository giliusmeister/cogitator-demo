# TESTING

Этот файл нужен как короткая карта тестового покрытия.

`ROADMAP.md` отвечает за стратегию.

`TODO.md` отвечает за ближайшие шаги.

`TESTING.md` отвечает на вопрос: что уже проверяем автоматически, а что пока остается дырой.

## Current test layers

### Unit tests

Покрыто:

- нормализация эмоций и состояний
- классификация `emotion/state/metaphor/interpretation`
- базовая логика `CBT_THOUGHT` и `CBT_EMOTION`

Файлы:

- `src/utils/affectNormalizer.test.ts`
- `src/dialogues/cbt-intake/runtime.test.ts`

### Dialogue regression tests

Покрыто:

- полный прогон первого этапа с явной автоматической мыслью
- полный прогон первого этапа без доступной мысли и с `thoughtStatus = deferred`
- сценарий, где пользователь сначала дает эмоцию, а мысль появляется позже
- сценарий с частично смешанными слотами в одном ответе
- полный smoke-прогон этапа `cognitive-evaluation`
- полный smoke-прогон этапа `belief-work`

Файл:

- `src/dialogues/cbt-intake/dialogueRegression.test.ts`
- `src/dialogues/cognitive-evaluation/dialogueRegression.test.ts`
- `src/dialogues/belief-work/dialogueRegression.test.ts`

## Thought record coverage map

### Already covered

- `thought reported`
- `thought deferred`
- `emotion-first entry`
- `mixed thought + emotion in one message`
- `late emotion intensity`
- `body phrasing like "трудно дышать"`
- `rawStatements` with `state` and `metaphor`
- completion of stage 1 through `END`
- sync of first session into `caseDataV3.sessions`

### Missing next

- несколько автоматических мыслей в одном эпизоде
- клиент отвечает не на тот вопрос, но дает полезный слот
- риск-ответ частичный или неоднозначный
- пользователь дает только тело, потом эмоцию, потом мысль
- пользователь дает интерпретацию вместо эмоции
- пользователь смешивает поведение и последствия
- пользователь возвращается и уточняет более ранний слот
- английские сценарии первого этапа

## Next workflow coverage

Следующие очереди на тесты:

1. множественные кейсы для `cognitive-evaluation`
2. множественные кейсы для `belief-work`
3. `summary/report generation`
4. `restore/replay/history`
5. полный end-to-end маршрут

## Rule for adding new tests

Каждый новый живой сбой желательно превращать в один из двух типов теста:

- unit test, если сломалась локальная эвристика
- dialogue regression test, если сломался пользовательский сценарий

Идеальный цикл:

`real case -> reproduced failure -> minimal fix -> regression test`
