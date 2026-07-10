const fs = require("fs");
const path = require("path");
const { cert, getApps, initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");
const { FieldPath } = require("firebase-admin/firestore");

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) {
    return;
  }

  const content = fs.readFileSync(filePath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const separatorIndex = trimmed.indexOf("=");
    if (separatorIndex <= 0) {
      continue;
    }

    const key = trimmed.slice(0, separatorIndex).trim();
    const value = trimmed.slice(separatorIndex + 1).trim().replace(/,$/, "");
    const currentValue = process.env[key];
    if (currentValue === undefined || currentValue === "") {
      process.env[key] = value;
    }
  }
}

function unquote(value) {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith("\"") && trimmed.endsWith("\"")) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }

  return trimmed;
}

function readServiceAccount() {
  const explicitPath =
    process.env.FIREBASE_SERVICE_ACCOUNT_PATH ||
    process.env.GOOGLE_APPLICATION_CREDENTIALS;

  if (explicitPath) {
    const cleanPath = unquote(explicitPath);
    const resolvedPath = path.isAbsolute(cleanPath)
      ? cleanPath
      : path.resolve(process.cwd(), cleanPath);

    if (!fs.existsSync(resolvedPath)) {
      throw new Error(`Service account file not found: ${resolvedPath}`);
    }

    try {
      return JSON.parse(fs.readFileSync(resolvedPath, "utf8"));
    } catch (error) {
      throw new Error(
        `Failed to parse service account file at ${resolvedPath}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  const inlineJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (inlineJson) {
    const cleanValue = unquote(inlineJson);
    if (
      cleanValue.endsWith(".json") ||
      cleanValue.includes("\\") ||
      cleanValue.includes("/")
    ) {
      const resolvedPath = path.isAbsolute(cleanValue)
        ? cleanValue
        : path.resolve(process.cwd(), cleanValue);

      if (!fs.existsSync(resolvedPath)) {
        throw new Error(`Service account file not found: ${resolvedPath}`);
      }

      try {
        return JSON.parse(fs.readFileSync(resolvedPath, "utf8"));
      } catch (error) {
        throw new Error(
          `Failed to parse service account file at ${resolvedPath}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }

    try {
      return JSON.parse(cleanValue);
    } catch (error) {
      throw new Error(
        "FIREBASE_SERVICE_ACCOUNT_JSON is set but is not valid JSON. " +
        "Prefer FIREBASE_SERVICE_ACCOUNT_PATH in .env, or clear the JSON variable.\n" +
        `Parse error: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  throw new Error(
    "Missing admin credentials. Set FIREBASE_SERVICE_ACCOUNT_PATH, " +
    "GOOGLE_APPLICATION_CREDENTIALS, or FIREBASE_SERVICE_ACCOUNT_JSON.",
  );
}

function getArg(name, index) {
  return process.argv[index] || process.env[name];
}

function looksLikeOutputPath(value) {
  return typeof value === "string" && /\.(txt|json|md)$/i.test(value.trim());
}

function looksLikeUuid(value) {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.trim())
  );
}

function writeOutputFile(outputPath, payload) {
  const resolvedPath = path.isAbsolute(outputPath)
    ? outputPath
    : path.resolve(process.cwd(), outputPath);
  fs.writeFileSync(resolvedPath, `${payload}\n`, "utf8");
  return resolvedPath;
}

async function main() {
  const projectRoot = path.resolve(__dirname, "..");
  loadEnvFile(path.join(projectRoot, ".env"));
  loadEnvFile(path.join(projectRoot, ".env.local"));

  const rawArgs = process.argv.slice(2).filter((value) => value !== undefined);
  const firstArg = rawArgs[0];
  const secondArg = rawArgs[1];

  const inferredUid =
    firstArg && !looksLikeUuid(firstArg) && !looksLikeOutputPath(firstArg)
      ? firstArg
      : undefined;
  const inferredSessionId =
    looksLikeUuid(firstArg)
      ? firstArg
      : secondArg && !looksLikeOutputPath(secondArg)
        ? secondArg
        : undefined;
  const inferredOutputPath =
    [secondArg, rawArgs[2]].find((value) => looksLikeOutputPath(value));

  const uid = process.env.FIREBASE_TARGET_UID || inferredUid;
  const sessionId = process.env.FIREBASE_SESSION_ID || inferredSessionId;
  const outputPath =
    process.env.FIREBASE_OUTPUT_PATH ||
    inferredOutputPath;
  const listLimit = Number(process.env.FIREBASE_SESSION_LIMIT || "20");

  if (!uid && !sessionId) {
    throw new Error(
      "Usage: node src/get-user.cjs <uid> [sessionId]\n" +
      "Or: node src/get-user.cjs \"\" <sessionId>\n" +
      "Or set FIREBASE_TARGET_UID in the environment.",
    );
  }

  const serviceAccount = readServiceAccount();
  const projectId = process.env.VITE_FIREBASE_PROJECT_ID || serviceAccount.project_id;

  if (getApps().length === 0) {
    initializeApp({
      credential: cert(serviceAccount),
      projectId,
    });
  }

  const db = getFirestore();

  async function findSessionAnywhere(targetSessionId) {
    const snapshot = await db
      .collectionGroup("sessions")
      .where(FieldPath.documentId(), "==", targetSessionId)
      .limit(5)
      .get();

    if (snapshot.empty) {
      return [];
    }

    return snapshot.docs.map((item) => {
      const pathSegments = item.ref.path.split("/");
      return {
        ownerUid: pathSegments[1],
        sessionId: item.id,
        refPath: item.ref.path,
        data: item.data(),
      };
    });
  }

  const userRecord = uid ? await getAuth().getUser(uid) : undefined;
  if (userRecord) {
    const userSummary = JSON.stringify({
      uid: userRecord.uid,
      email: userRecord.email,
      displayName: userRecord.displayName,
      disabled: userRecord.disabled,
      createdAt: userRecord.metadata.creationTime,
      lastSignInAt: userRecord.metadata.lastSignInTime,
    }, null, 2);
    console.log(userSummary);
  }

  if (sessionId) {
    const sessionRef = uid ? db.doc(`users/${uid}/sessions/${sessionId}`) : undefined;
    const snapshot = sessionRef ? await sessionRef.get() : undefined;

    if (!snapshot?.exists) {
      const matches = await findSessionAnywhere(sessionId);
      if (matches.length === 0) {
        console.log(`Session ${sessionId} not found${uid ? ` for uid ${uid}` : ""}.`);
        return;
      }

      const payload = JSON.stringify({
        searchedUid: uid,
        foundCount: matches.length,
        sessions: matches.map((match) => ({
          ownerUid: match.ownerUid,
          refPath: match.refPath,
          sessionId: match.sessionId,
          ...match.data,
        })),
      }, null, 2);
      console.log(payload);
      if (outputPath) {
        const savedPath = writeOutputFile(outputPath, payload);
        console.log(`Saved session export to ${savedPath}`);
      }
      return;
    }

    const payload = JSON.stringify({
      sessionId: snapshot.id,
      ...snapshot.data(),
    }, null, 2);
    console.log(payload);
    if (outputPath) {
      const savedPath = writeOutputFile(outputPath, payload);
      console.log(`Saved session export to ${savedPath}`);
    }
    return;
  }

  const sessionsSnapshot = await db
    .collection(`users/${uid}/sessions`)
    .orderBy("clientUpdatedAt", "desc")
    .limit(listLimit)
    .get();

  const sessions = sessionsSnapshot.docs.map((item) => {
    const data = item.data();
    return {
      sessionId: item.id,
      clientUpdatedAt: data.clientUpdatedAt,
      stage: data.sessionContext?.meta?.stage,
      messageCount: data.sessionContext?.meta?.messageCount,
      currentWorkflowStep: data.currentWorkflowStep,
      snapshotCount: data.snapshotCount,
    };
  });

  const listingPayload = JSON.stringify({
    uid,
    sessionCount: sessions.length,
    sessions,
  }, null, 2);
  console.log(listingPayload);

  const latestSession = sessionsSnapshot.docs[0];
  if (!latestSession) {
    if (outputPath) {
      const savedPath = writeOutputFile(outputPath, listingPayload);
      console.log(`Saved session listing to ${savedPath}`);
    }
    return;
  }

  const latestPayload = JSON.stringify({
    sessionId: latestSession.id,
    ...latestSession.data(),
  }, null, 2);

  if (outputPath) {
    const savedPath = writeOutputFile(outputPath, latestPayload);
    console.log(`Saved latest session export to ${savedPath}`);
  }
}

main().catch((error) => {
  console.error("Failed to read user/session data via Firebase Admin.");
  if (error instanceof Error) {
    console.error(error.message);
    if (error.stack) {
      console.error(error.stack);
    }
  } else {
    console.error(error);
  }
  process.exitCode = 1;
});
