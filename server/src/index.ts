import dotenv from "dotenv";
import fs from "node:fs";
import type { Server } from "node:http";
import { cert, initializeApp } from "firebase-admin/app";
import path from "node:path";

import { createApp } from "./app";

dotenv.config();

const PORT = process.env.PORT || 3001;

function parseServiceAccountFromEnv() {
  const serviceAccountPath =
    process.env.FIREBASE_SERVICE_ACCOUNT_PATH || process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (serviceAccountPath) {
    const resolvedPath = path.resolve(serviceAccountPath);
    const fileContents = fs.readFileSync(resolvedPath, "utf8");
    return JSON.parse(fileContents);
  }

  const inlineJson =
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON || process.env.FIREBASE_SERVICE_ACCOUNT;
  if (inlineJson) {
    return JSON.parse(inlineJson);
  }

  return undefined;
}

export function initializeFirebaseAdminFromEnv() {
  try {
    const serviceAccount = parseServiceAccountFromEnv();
    if (serviceAccount) {
      initializeApp({ credential: cert(serviceAccount) });
      return true;
    }

    console.warn("Firebase Admin не инициализирован — токены не проверяются");
    return false;
  } catch (error) {
    console.error("Не удалось инициализировать Firebase Admin:", error);
    return false;
  }
}

const firebaseAdminReady = initializeFirebaseAdminFromEnv();

if (!firebaseAdminReady) {
  console.error("FATAL: Firebase Admin is required. Set FIREBASE_SERVICE_ACCOUNT_PATH or FIREBASE_SERVICE_ACCOUNT_JSON.");
  process.exit(1);
}

const app = createApp(firebaseAdminReady);

const server = app.listen(PORT, () => {
  console.log(`AI Proxy + Auth on http://localhost:${PORT}`);
});

let isShuttingDown = false;

function shutdown(signal: string, httpServer: Server) {
  if (isShuttingDown) {
    return;
  }

  isShuttingDown = true;
  console.log(`Received ${signal}, shutting down HTTP server...`);

  const forceExitTimer = setTimeout(() => {
    console.error("Graceful shutdown timed out, forcing exit");
    process.exit(1);
  }, 10000);
  forceExitTimer.unref();

  httpServer.close((error) => {
    clearTimeout(forceExitTimer);

    if (error) {
      console.error("Failed to close HTTP server cleanly:", error);
      process.exit(1);
      return;
    }

    console.log("HTTP server stopped cleanly");
    process.exit(0);
  });
}

process.on("SIGINT", () => {
  shutdown("SIGINT", server);
});

process.on("SIGTERM", () => {
  shutdown("SIGTERM", server);
});
