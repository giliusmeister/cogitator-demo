# Server Setup

## 1. Server env

Create `server/.env` from `server/.env.example`.

Minimum required fields:

```env
PORT=3001

DEEPSEEK_API_KEY=...
DEEPSEEK_BASE_URL=https://api.deepseek.com
```

Or for OpenRouter:

```env
OPENROUTER_API_KEY=sk-or-...
OPENROUTER_BASE_URL=https://openrouter.ai/api/v1
```

If you want Firebase token validation on the server, also set one of these:

```env
FIREBASE_SERVICE_ACCOUNT_PATH=C:\path\to\service-account.json
```

or

```env
FIREBASE_SERVICE_ACCOUNT_JSON={"type":"service_account",...}
```

If Firebase Admin is not configured, the server still works, but without token verification.

## 2. Start server

From `server/`:

```powershell
npm install
npm run dev
```

Default local URL:

```text
http://localhost:3001
```

Health check:

```text
http://localhost:3001/health
```

## 3. Frontend env

In the root `.env`, set:

```env
VITE_AI_TRANSPORT=server
VITE_AI_API_BASE_URL=http://localhost:3001
```

`VITE_AI_PROVIDER` can stay as it is, for example:

```env
VITE_AI_PROVIDER=deepseek
```

## 4. Start frontend

From the project root:

```powershell
npm run dev
```

In the UI:

- set `AI mode` to `server`
- keep the needed provider (`deepseek` or `openrouter`)

## 5. Notes

- In `local` mode the frontend talks to the AI provider directly.
- In `server` mode the frontend sends requests to `POST /api/ai/chat`.
- If Firebase auth is enabled and Firebase Admin SDK is configured on the server, sign in in the app before using server mode.
