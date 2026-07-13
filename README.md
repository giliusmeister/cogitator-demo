# CBT Cogitator

Веб-приложение для структурированного наблюдения за когнитивными, эмоциональными и поведенческими процессами в формате CBT-интервью. В пользовательском интерфейсе — наблюдательный диалоговый протокол: он ведет диалог по слотам, собирает `sessionContext`, отслеживает риски, сохраняет сессию в Firebase и формирует краткое резюме для терапевта.

## Что уже реализовано

- React + TypeScript + Vite
- `SessionContext`, FSM этапов и слот-система (non-linear slot-based intake)
- нормализатор (`src/normalizer/`) — классификаторы body, behavior, consequence, thought с конфигурируемыми лексиконами
- `risk checker` с кризисным ответом и остановкой обычного сценария
- AI layer с провайдерами `mock`, `openrouter`, `deepseek`
- реальные AI-вызовы для extraction, dialogue policy и therapist summary
- fallback на локальную логику, если AI-ответ невалиден
- обработка `429` и повторные запросы через настройки в `.env`
- RU/EN интерфейс и language-aware prompts
- чат с мгновенным показом сообщения клиента и спиннером во время ответа
- repair-слой для summary и нормализация шкалы интенсивности `0-10 -> 0-100`
- debug-панель со снапшотами и переходами назад/вперед по истории
- пересчёт следующего шага в debug-режиме на основе ответов из сохранённой сессии с форком в новую сессию
- сохранение сессий в Firebase Auth + Firestore
- экспорт резюме в Markdown
- приблизительная оценка токенов
- серверные шаблоны для `Nginx` proxy + `systemd`
- `caseDataV3` как единый источник правды для восстановления снапшотов

## Как сейчас устроены протоколы

- первый протокол (`thought record`) собирает ситуацию, автоматические мысли, эмоции, телесные реакции, поведение и последствия и сохраняет их в `SessionContext`
- заполнение идёт по слотам ( Situation, Thought, Emotion, Body, Behavior, Consequences ) — не по фиксированной последовательности, а в том порядке, в котором пользователь предоставляет данные
- приложение не требует от пользователя немедленно назвать автоматическую мысль — если мысль пока не выделяется, эпизод всё равно считается собранным и работа продолжается
- эмоция может быть входной точкой: сначала описывается переживание, потом — ситуация и мысль
- после двух неудачных попыток вопроса о мысли меняется когнитивный «угол атаки» (вопрос о значении, об эмоции, о теле)
- второй протокол (`cognitive evaluation`) берет список автоматических мыслей из первого этапа и, если мыслей несколько, проходит их по циклу по одной
- во втором протоколе показывается явный прогресс вида `Мысль 2 из 3`
- после завершения цикла выводится короткое финальное сообщение о том, что разбор всех мыслей завершён

## Запуск

```powershell
npm install
npm run dev
```

Для запуска в локальной сети:

```powershell
npm run dev:lan
```

По умолчанию приложение работает в `mock`-режиме и не требует API-ключа.

## Переменные окружения

Создайте `.env` на основе `.env.example`.

### Базовые

```env
APP_HOST=127.0.0.1
APP_PORT=4173
VITE_AI_PROVIDER=mock
VITE_DEFAULT_UI_LANGUAGE=ru
```

`APP_HOST` и `APP_PORT` используются в `vite.config.ts` для `dev` и `preview`.

### OpenRouter

```env
VITE_AI_PROVIDER=openrouter
VITE_OPENROUTER_API_KEY=...
VITE_OPENROUTER_BASE_URL=https://openrouter.ai/api/v1
VITE_OPENROUTER_DEFAULT_MODEL=openrouter/free
VITE_OPENROUTER_SUMMARY_MODEL=openrouter/free
VITE_OPENROUTER_EXTRACTION_MODEL=openrouter/free
VITE_OPENROUTER_MAX_RETRIES=3
VITE_OPENROUTER_RETRY_DELAY_MS=1500
```

`openrouter/free` поддерживается как диспетчер бесплатных моделей, поэтому приложение не привязано к одной конкретной free-модели.

`VITE_OPENROUTER_MAX_RETRIES` и `VITE_OPENROUTER_RETRY_DELAY_MS` относятся к прямым вызовам OpenRouter из браузера в `local`-режиме.

### DeepSeek

```env
VITE_AI_PROVIDER=deepseek
VITE_DEEPSEEK_API_KEY=...
VITE_DEEPSEEK_BASE_URL=https://api.deepseek.com
VITE_DEEPSEEK_DEFAULT_MODEL=deepseek-v4-flash
VITE_DEEPSEEK_SUMMARY_MODEL=deepseek-v4-pro
VITE_DEEPSEEK_EXTRACTION_MODEL=deepseek-v4-flash
VITE_DEEPSEEK_MAX_RETRIES=3
VITE_DEEPSEEK_RETRY_DELAY_MS=1500
```

Если модель записана как `deepseek-v4-pro[1m]` или `deepseek-v4-flash[1m]`, приложение автоматически убирает суффикс и отправляет корректное API-имя.

`VITE_DEEPSEEK_MAX_RETRIES` и `VITE_DEEPSEEK_RETRY_DELAY_MS` относятся к прямым вызовам DeepSeek из браузера в `local`-режиме.

Важно: хранить AI-ключи во фронтенде допустимо только для локальной разработки. Для production используйте `server/` как AI proxy.

### Server Mode

```env
VITE_AI_TRANSPORT=server
VITE_AI_API_BASE_URL=https://your-vps.example.com
VITE_AI_SERVER_MAX_RETRIES=2
VITE_AI_SERVER_RETRY_DELAY_MS=1500
```

Здесь логика другая:

- `VITE_AI_TRANSPORT=server` переключает клиент на backend endpoint `/api/ai/chat`
- `VITE_AI_API_BASE_URL` задает базовый URL сервера, если он отличается от текущего origin
- `VITE_AI_SERVER_MAX_RETRIES` и `VITE_AI_SERVER_RETRY_DELAY_MS` управляют клиентскими повторами именно в `server`-mode, когда backend вернул финальный `429`

Отдельно от этого сам backend тоже может делать свои повторы по `429` через настройки в `server/.env`.

## Firebase

Приложение сохраняет сессии в Firestore и авторизует пользователей через Firebase Authentication с email/password.

### Что используется сейчас

- Firebase Web App
- Firebase Authentication
- вход по `email/password`
- если аккаунта еще нет, он создается автоматически при первом входе
- Firestore
- структура хранения `users/{uid}/sessions/{sessionId}`
- пользователь видит и изменяет только свои сессии

### Что включить в консоли Firebase

1. `Authentication -> Sign-in method -> Email/Password -> Enable`
2. `Firestore Database`
3. вручную создавать пользователей не обязательно, приложение умеет регистрировать их само при первом входе

### Что заполнить в `.env`

```env
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_FIREBASE_MEASUREMENT_ID=
VITE_FIREBASE_AUTO_LONG_POLLING=false
VITE_FIREBASE_FORCE_LONG_POLLING=false
VITE_FIREBASE_USE_FETCH_STREAMS=true
```

### Если в консоли браузера шумят Firestore transport GET/Write channel

Когда запись фактически проходит, такие сообщения нередко связаны именно с transport-слоем Firestore Web SDK, а не с логической ошибкой приложения. Для сравнения можно попробовать более совместимый режим:

```env
VITE_FIREBASE_USE_FETCH_STREAMS=false
VITE_FIREBASE_AUTO_LONG_POLLING=true
```

Если у вас есть другой проект на том же стеке без этих сообщений, полезно сравнить:

- настройки `Authentication` и `Authorized domains`
- `firestore.rules`
- значения transport-флагов в `.env`
- origin, с которого открыт dev/prod клиент
- наличие `App Check`, прокси, VPN, браузерных расширений

### Публикация rules

```powershell
firebase deploy --only firestore:rules
```

Файл правил: `firestore.rules`.

## Деплой через Nginx proxy

Для первой серверной схемы добавлена папка [server/README.md](C:/Users/iparshikov/projects/cbt-cogitator/server/README.md) с готовыми шаблонами:

- `server/nginx/cbt-cogitator.conf.template`
- `server/systemd/cbt-cogitator-server.service`
- `server/.env.example`

Для фронтенда и локального `vite` используются:

```env
APP_PORT=4173
```

Она используется в `vite.config.ts` для `dev` и `preview`.

Для Node AI proxy в `server/.env` используется отдельная переменная:

```env
PORT=3001
```

Шаблон `systemd` для backend запускает `node dist/index.js` напрямую, без `bash` и `npm run start`, чтобы сервис корректно завершался через `systemd stop`.

## Структура проекта

```text
src/
  ai/
  cbt/
  components/
  dialogue-core/
  dialogues/
  firebase/
  i18n/
  normalizer/
  pages/
  prompts/
  store/
  utils/
server/
  nginx/
  systemd/
```

## Firebase CLI

Для инспекции сессий из командной строки:

```powershell
cd server
npx ts-node src/cli.ts list <uid>                              # список сессий
npx ts-node src/cli.ts get <uid> <sessionId>                   # детали сессии
npx ts-node src/cli.ts export <uid> <sessionId> --format json  # экспорт в JSON
npx ts-node src/cli.ts export <uid> <sessionId> --format md    # экспорт в Markdown
npx ts-node src/cli.ts search <uid> <query>                    # поиск по содержимому
```

Требует `FIREBASE_SERVICE_ACCOUNT_PATH` или `FIREBASE_SERVICE_ACCOUNT_JSON` в `server/.env`.

## Test Coverage

| Protocol | File | Tests | Scenarios |
|----------|------|-------|-----------|
| Thought Record (intake) | `dialogueRegression.test.ts` | 18 | emotion-first, body-first, mixed, no-thought, deferred, short answers, no consequences, thought recovery, caseDataV3 snapshot |
| Cognitive Evaluation | `dialogueRegression.test.ts` | 7 | full cycle, neutral usefulness, restart, action-plan rejection, hybrid thought, auto-trimmed |
| Belief Work | `dialogueRegression.test.ts` | 20 | downward arrow, belief evaluation, adaptive belief, homework, multi-step, edge cases |
| Slot model | `slotModel.test.ts` | 11 | slot state transitions, completeness |
| Slot extraction | `slotStateExtraction.test.ts` | 9 | body, behavior, consequence, thought extraction |
| Session store | `sessionStore.test.ts` | 15 | caseDataV3 snapshot, round-trip, restoreSession sync |
| AI proxy (server) | `ai-chat.test.ts` | 6 | proxy, rate limit, auth, empty content |
| Normalization | `normalize.test.ts` | 28 | text normalization, unique strings |
| Other | `runtime.test.ts`, `aiService.test.ts`, `health.test.ts` | 6 | extraction, service, health |

**Total: 121 tests (114 frontend + 7 server)**

## Статус TODO

### Реализовано

- Firebase используется как основное хранилище сессий
- сохранение идет в структуру `users/{uid}/sessions/{sessionId}`
- подключено новое Firebase Web App и клиентская конфигурация
- добавлен слой Firestore rules под пользовательскую модель доступа
- эвристический extraction заменен на реальные AI-вызовы
- добавлена первичная подготовка к серверному деплою через `Nginx` proxy
- добавлены тесты для 20+ учебных сценариев (включая emotion-first, body-first, mixed multi-slot, thought recovery)
- реализована слот-система (non-linear slot-based intake) с классификаторами и адаптивными вопросами
- `caseDataV3` как единый источник правды для снапшотов

### Еще осталось

- довести production-конфигурацию `server/` и `nginx` под реальный домен
- при желании разделить роли `therapist/admin/client`, если понадобится не только личное хранение
- при желании раздавать `dist/` напрямую через `nginx`, если AI proxy нужен отдельно от фронтенда

## Полезные команды

```powershell
npm run dev
npm run dev:lan
npm run build
npm run preview
firebase deploy --only firestore:rules
```
