# CBT Cogitator

Веб-приложение для структурированного вводного CBT-интервью. В пользовательском интерфейсе это психологический помощник: он ведет диалог по шагам, собирает `sessionContext`, отслеживает риски, сохраняет сессию в Firebase и формирует краткое резюме для терапевта.

## Что уже реализовано

- React + TypeScript + Vite
- `SessionContext`, FSM этапов и `completeness checker`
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

## Как сейчас устроены протоколы

- первый протокол (`thought record`) собирает ситуацию, автоматические мысли, эмоции, телесные реакции, поведение и последствия и сохраняет их в `SessionContext`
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

Важно: хранить AI-ключи во фронтенде допустимо только для локальной разработки. Для production нужен backend/proxy.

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
- `server/systemd/cbt-cogitator-preview.service`
- `server/deploy.env.example`

Ключевая переменная для порта:

```env
APP_PORT=4173
```

Она используется в `vite.config.ts` для `dev` и `preview`, а на сервере тем же значением можно заполнить `nginx proxy_pass`.

## Структура проекта

```text
src/
  ai/
  cbt/
  components/
  firebase/
  i18n/
  pages/
  prompts/
  store/
  utils/
server/
  nginx/
  systemd/
```

## Статус TODO

### Реализовано

- Firebase используется как основное хранилище сессий
- сохранение идет в структуру `users/{uid}/sessions/{sessionId}`
- подключено новое Firebase Web App и клиентская конфигурация
- добавлен слой Firestore rules под пользовательскую модель доступа
- эвристический extraction заменен на реальные AI-вызовы
- добавлена первичная подготовка к серверному деплою через `Nginx` proxy

### Еще осталось

- добавить тесты для 5-10 учебных сценариев
- вынести production-доступ к AI за backend/proxy
- при желании разделить роли `therapist/admin/client`, если понадобится не только личное хранение
- при желании заменить `vite preview` на более production-friendly схему раздачи

## Полезные команды

```powershell
npm run dev
npm run dev:lan
npm run build
npm run preview
firebase deploy --only firestore:rules
```
