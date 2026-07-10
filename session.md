# Session Notes

## Current project location

Active project:

`C:\Users\iparshikov\projects\cbt-cogitator`

## GitHub

- Repo: `https://github.com/giliusmeister/cbt-cogitator`
- Visibility: private
- Remote: `origin`
- Default branch currently used: `master`

## Current status

Проект уже вышел за рамки стартового MVP.

Сейчас реализованы:

- структурированный диалоговый flow для вводной CBT-сессии
- локальная FSM-логика с пропуском уже заполненных этапов
- реальные AI-вызовы для extraction, dialogue policy и summary
- провайдеры `openrouter` и `deepseek`, плюс `mock`
- retry-обработка для `429` через `.env`
- RU/EN UI и prompts с ответом на выбранном языке
- repair summary, включая нормализацию интенсивностей `0-10 -> 0-100`
- мгновенный показ сообщения клиента и спиннер во время ответа
- debug history со снапшотами и переходами по сохраненным состояниям
- Firebase Auth + Firestore autosave
- email/password sign-in
- структура хранения `users/{uid}/sessions/{sessionId}`

## Firebase status

Текущая схема хранения уже переведена на пользовательскую модель:

- сессии пишутся в Firestore
- каждый пользователь читает и изменяет только свои документы
- в UI используется email/password auth
- есть transport flags для проблемных браузерных соединений:
  - `VITE_FIREBASE_AUTO_LONG_POLLING`
  - `VITE_FIREBASE_FORCE_LONG_POLLING`
  - `VITE_FIREBASE_USE_FETCH_STREAMS`

Rules публикуются командой:

```powershell
firebase deploy --only firestore:rules
```

## TODO status

### Done

- Использовать Firebase как основное хранилище данных сессий
- Перевести хранение в структуру `users/{uid}/sessions/{sessionId}`
- Подготовить Firestore rules под пользовательский доступ
- Перевести аутентификацию на Firebase email/password
- Заменить эвристический extraction на реальные AI-вызовы

### Remaining

- Добавить тесты для 5-10 учебных сценариев
- Вынести production-доступ к AI за backend/proxy
- При необходимости ввести роли и разделение доступа между терапевтами, администраторами и клиентами
- При желании сравнить transport-настройки с другим Firebase-проектом, где нет шумных `GET Write/channel`

## Recommended next steps

1. Проверить `Authentication -> Email/Password` и задеплоить обновленные `firestore.rules`.
2. Если `GET Write/channel` продолжают шуметь, сравнить этот проект с другим рабочим Firebase-проектом по `rules`, `Authorized domains`, transport-флагам и origin.
3. Перед production вынести AI-вызовы в backend/proxy и пересобрать auth/rules под финальную multi-user схему.

## Notes for reopening

Если нужно быстро проверить логику диалога, удобнее использовать снапшоты в debug-панели, а не начинать сессию заново.
