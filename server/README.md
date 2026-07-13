# Server Deployment

Подготовка развертывания `cbt-cogitator` на Linux-сервере в схеме с отдельным доменным именем или отдельным `server_name` для этого проекта.

Важно:
- эта папка описывает серверный AI proxy и служебные backend-route'ы
- для production AI-ключи лучше не хранить во фронтенде; используйте `server/` как отдельный AI proxy
- Firebase в текущей схеме может продолжать работать напрямую из браузера, а Firebase Admin на сервере нужен только для серверных проверок и операций от имени backend
- path-разводка с другим проектом не требуется, если у `cbt-cogitator` свой отдельный `server_name`

## Что лежит в папке

- `.env.example` — пример переменных для сервера
- `nginx/cbt-cogitator.conf.template` — шаблон `nginx`-конфига
- `systemd/cbt-cogitator-server.service` — пример `systemd`-unit для запуска Node-сервера

## Переменные сервера

Пример (`.env` в `server/`):

```env
PORT=3001
SERVER_NAME=example.com
APP_DIR=/opt/cbt-cogitator
FIREBASE_SERVICE_ACCOUNT_PATH=/opt/cbt-cogitator/secrets/firebase-admin.json
```

`PORT` используется Node-сервером (AI proxy). Он не связан с фронтендовым `APP_PORT` из корневого `.env`.

Для генерации Nginx-конфига используются переменные из `deploy.env`:

```env
SERVER_NAME=example.com
APP_DIR=/opt/cbt-cogitator
PORT=3001
```

## Базовая схема

1. Склонировать проект на сервер.
2. Установить зависимости в корне проекта и в `server/`: `npm install`.
3. Собрать фронтенд: `npm run build`.
4. Собрать сервер: `cd server && npm run build`.
5. Создать файл окружения на сервере: `/opt/cbt-cogitator/server/.env`.
6. Скопировать `dist/` в `/opt/cbt-cogitator/dist/` (Nginx раздаёт его напрямую).
7. Настроить `systemd`, чтобы Node-сервер запускался из `/opt/cbt-cogitator/server`.
8. Настроить `nginx server_name` для `cbt-cogitator` и включить сайт.
9. Перезапустить `systemd` и `nginx`.

## Пример .env

Создайте файл:

```bash
cp server/.env.example server/.env
```

И заполните:

```env
PORT=3001
SERVER_NAME=example.com
APP_DIR=/opt/cbt-cogitator
FIREBASE_SERVICE_ACCOUNT_PATH=/opt/cbt-cogitator/secrets/firebase-admin.json
```

## systemd

Пример установки unit:

```bash
sudo cp server/systemd/cbt-cogitator-server.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable cbt-cogitator-server
sudo systemctl start cbt-cogitator-server
sudo systemctl status cbt-cogitator-server
```

Шаблон запускает сервер напрямую через `node /opt/cbt-cogitator/server/dist/index.js`, без `bash -lc` и без `npm run start`. Это упрощает корректную остановку процесса под `systemd`.

Если проект лежит не в `/opt/cbt-cogitator`, поправьте `WorkingDirectory`, `EnvironmentFile` и путь в `ExecStart` в unit.

## Nginx

Шаблон [cbt-cogitator.conf.template](server/nginx/cbt-cogitator.conf.template) раздаёт статический фронтенд напрямую через Nginx и проксирует `/api/` и `/health` на Node-сервер:

- `${SERVER_NAME}` — доменное имя проекта
- `${APP_DIR}` — путь к проекту на сервере (оттуда раздаётся `dist/`)
- `${PORT}` — порт Node.js backend

### Генерация конфига

```bash
source server/deploy.env
envsubst '${SERVER_NAME} ${APP_DIR} ${PORT}' \
  < server/nginx/cbt-cogitator.conf.template \
  | sudo tee /etc/nginx/sites-available/cbt-cogitator.conf > /dev/null
```

Включение сайта:

```bash
sudo ln -sf /etc/nginx/sites-available/cbt-cogitator.conf /etc/nginx/sites-enabled/cbt-cogitator.conf
sudo nginx -t
sudo systemctl reload nginx
```

## Обновление после новой версии

```bash
git pull
npm install
npm run build
cp -r dist/ /opt/cbt-cogitator/dist/
cd server && npm install && npm run build
sudo systemctl daemon-reload
sudo systemctl restart cbt-cogitator-server
```

## Health Check

Для monitor rule удобно использовать `GET /health`.

- нормальный ответ сервиса: HTTP `200`
- в теле ожидается `"status":"ok"`
- поле `firebaseAdminReady` лучше считать дополнительным диагностическим сигналом, а не обязательным условием доступности сервиса

Пример для `monit`:

```monit
check host cbt-cogitator with address localhost
    start program = "/usr/bin/systemctl start cbt-cogitator"
    stop program = "/usr/bin/systemctl stop cbt-cogitator"
    if failed
        port 3001
        protocol http
        request "/health"
        status = 200
    then restart
```

## Что можно улучшить позже

- при необходимости выделить отдельный backend-vhost для `/api/ai/chat` и `/health`
- добавить `https` через `certbot`
- добавить deploy script
- автоматизировать копирование `dist/` на сервер
