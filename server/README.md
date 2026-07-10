# Server Deployment

Подготовка развертывания `cbt-cogitator` на Linux-сервере с `Nginx` в режиме reverse proxy к `Vite preview`.

Важно:
- это не идеальная production-схема для Vite-приложения, но она удобна для первого деплоя
- для production AI-ключи лучше не хранить во фронтенде; нужен отдельный backend/proxy
- Firebase в текущей схеме продолжает работать напрямую из браузера

## Что лежит в папке

- `deploy.env.example` — пример переменных для сервера
- `nginx/cbt-cogitator.conf.template` — шаблон `nginx`-конфига
- `systemd/cbt-cogitator-preview.service` — пример `systemd`-unit для запуска `vite preview`

## Переменные

Пример:

```env
APP_HOST=127.0.0.1
APP_PORT=4173
SERVER_NAME=example.com
APP_DIR=/opt/cbt-cogitator
```

`APP_PORT` используется и для `vite preview`, и для `nginx proxy_pass`.

## Базовая схема

1. Склонировать проект на сервер.
2. Установить зависимости: `npm install`.
3. Собрать приложение: `npm run build`.
4. Создать файл окружения на сервере, например `/opt/cbt-cogitator/server/deploy.env`.
5. Настроить `systemd`, чтобы `vite preview` слушал `APP_HOST:APP_PORT`.
6. Сгенерировать `nginx`-конфиг из шаблона и включить сайт.
7. Перезапустить `systemd` и `nginx`.

## Пример deploy.env

Создайте файл:

```bash
cp server/deploy.env.example server/deploy.env
```

И заполните:

```env
APP_HOST=127.0.0.1
APP_PORT=4173
SERVER_NAME=example.com
APP_DIR=/opt/cbt-cogitator
```

## systemd

Пример установки unit:

```bash
sudo cp server/systemd/cbt-cogitator-preview.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable cbt-cogitator-preview
sudo systemctl start cbt-cogitator-preview
sudo systemctl status cbt-cogitator-preview
```

Если проект лежит не в `/opt/cbt-cogitator`, поправьте `WorkingDirectory` и `EnvironmentFile` в unit.

## Nginx

Шаблон использует переменные `${SERVER_NAME}` и `${APP_PORT}`.

Пример генерации:

```bash
export SERVER_NAME=example.com
export APP_PORT=4173
envsubst '${SERVER_NAME} ${APP_PORT}' \
  < server/nginx/cbt-cogitator.conf.template \
  | sudo tee /etc/nginx/sites-available/cbt-cogitator.conf > /dev/null
```

Дальше включение сайта:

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
sudo systemctl restart cbt-cogitator-preview
```

## Что можно улучшить позже

- заменить `vite preview` на отдельный static server или на прямую раздачу `dist` через `nginx`
- вынести AI-вызовы в backend
- добавить `https` через `certbot`
- добавить health-check и deploy script
