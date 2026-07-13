#!/usr/bin/env node

/**
 * Firebase session inspection CLI.
 *
 * Usage:
 *   npx ts-node src/cli.ts list <uid>
 *   npx ts-node src/cli.ts get <uid> <sessionId>
 *   npx ts-node src/cli.ts export <uid> <sessionId> [--format json|md]
 *   npx ts-node src/cli.ts search <uid> <query>
 *
 * Requires FIREBASE_SERVICE_ACCOUNT_PATH or FIREBASE_SERVICE_ACCOUNT_JSON env var.
 */

import dotenv from "dotenv";
import fs from "node:fs";
import path from "node:path";
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

dotenv.config({ path: path.resolve(__dirname, "../.env") });

function parseServiceAccount() {
  const serviceAccountPath =
    process.env.FIREBASE_SERVICE_ACCOUNT_PATH || process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (serviceAccountPath) {
    return JSON.parse(fs.readFileSync(path.resolve(serviceAccountPath), "utf8"));
  }
  const inlineJson =
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON || process.env.FIREBASE_SERVICE_ACCOUNT;
  if (inlineJson) {
    return JSON.parse(inlineJson);
  }
  return undefined;
}

function initFirebase() {
  const serviceAccount = parseServiceAccount();
  if (!serviceAccount) {
    console.error("No Firebase service account found. Set FIREBASE_SERVICE_ACCOUNT_PATH or FIREBASE_SERVICE_ACCOUNT_JSON.");
    process.exit(1);
  }
  initializeApp({ credential: cert(serviceAccount) });
  return getFirestore();
}

function formatTimestamp(value: unknown): string {
  if (!value) return "—";
  if (typeof value === "string") {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString("ru-RU");
  }
  return String(value);
}

function truncate(text: string, maxLen: number): string {
  return text.length > maxLen ? text.slice(0, maxLen) + "..." : text;
}

async function listSessions(db: FirebaseFirestore.Firestore, uid: string) {
  const sessionsRef = db.collection(`users/${uid}/sessions`);
  const snapshot = await sessionsRef.orderBy("clientUpdatedAt", "desc").limit(20).get();

  if (snapshot.empty) {
    console.log(`No sessions found for uid: ${uid}`);
    return;
  }

  console.log(`\nSessions for ${uid} (${snapshot.size} shown):\n`);
  console.log(
    "Session ID".padEnd(20) +
    "Updated".padEnd(22) +
    "Stage".padEnd(24) +
    "Messages".padEnd(10) +
    "Snapshots".padEnd(10) +
    "Step",
  );
  console.log("-".repeat(100));

  for (const doc of snapshot.docs) {
    const data = doc.data();
    const meta = data.sessionContext?.meta;
    console.log(
      doc.id.padEnd(20) +
      formatTimestamp(data.clientUpdatedAt).padEnd(22) +
      (meta?.stage ?? "START").padEnd(24) +
      String(meta?.messageCount ?? data.messages?.length ?? 0).padEnd(10) +
      String(data.snapshotCount ?? data.history?.length ?? 0).padEnd(10) +
      (data.currentWorkflowStep ?? "—"),
    );
  }
  console.log();
}

async function getSession(db: FirebaseFirestore.Firestore, uid: string, sessionId: string) {
  const doc = await db.doc(`users/${uid}/sessions/${sessionId}`).get();
  if (!doc.exists) {
    console.error(`Session ${sessionId} not found for uid: ${uid}`);
    process.exit(1);
  }

  const data = doc.data()!;
  const meta = data.sessionContext?.meta;
  const caseData = data.sessionContext?.caseDataV3;

  console.log(`\nSession: ${sessionId}`);
  console.log(`  Owner: ${uid}`);
  console.log(`  Updated: ${formatTimestamp(data.clientUpdatedAt)}`);
  console.log(`  Stage: ${meta?.stage ?? "START"}`);
  console.log(`  Messages: ${meta?.messageCount ?? 0}`);
  console.log(`  Snapshots: ${data.snapshotCount ?? 0}`);
  console.log(`  Workflow step: ${data.currentWorkflowStep ?? "—"}`);
  console.log(`  Client name: ${data.sessionContext?.clientName ?? "—"}`);

  if (caseData) {
    console.log(`  Case data:`);
    console.log(`    Problems: ${caseData.problems?.length ?? 0}`);
    console.log(`    Thoughts: ${caseData.thoughtRecords?.length ?? 0}`);
    console.log(`    Goals: ${caseData.goals?.length ?? 0}`);
    console.log(`    Reviews: ${caseData.reviews?.length ?? 0}`);
    console.log(`    Beliefs: ${caseData.beliefs?.length ?? 0}`);
    console.log(`    Risks: ${JSON.stringify(caseData.risks ?? {})}`);
  }

  const messages = data.messages ?? [];
  if (messages.length > 0) {
    console.log(`\n  Last 5 messages:`);
    for (const msg of messages.slice(-5)) {
      const role = msg.role === "bot" ? "BOT" : msg.role === "user" ? "USR" : msg.role.toUpperCase();
      console.log(`    [${role}] ${truncate(msg.text, 120)}`);
    }
  }
  console.log();
}

function buildMarkdown(session: Record<string, unknown>, sessionId: string, uid: string): string {
  const sc = session.sessionContext as Record<string, unknown> | undefined;
  const meta = sc?.meta as Record<string, unknown> | undefined;
  const messages = (session.messages ?? []) as Array<{ role: string; text: string }>;
  const caseData = sc?.caseDataV3 as Record<string, unknown> | undefined;

  const lines: string[] = [];
  lines.push(`# Session ${sessionId}`);
  lines.push("");
  lines.push(`- **UID:** ${uid}`);
  lines.push(`- **Updated:** ${formatTimestamp(session.clientUpdatedAt)}`);
  lines.push(`- **Stage:** ${meta?.stage ?? "START"}`);
  lines.push(`- **Messages:** ${meta?.messageCount ?? 0}`);
  lines.push(`- **Workflow:** ${session.currentWorkflowStep ?? "—"}`);
  lines.push(`- **Client:** ${sc?.clientName ?? "—"}`);
  lines.push("");

  if (caseData?.risks) {
    lines.push("## Risks");
    const risks = caseData.risks as Record<string, string>;
    for (const [key, value] of Object.entries(risks)) {
      if (key === "crisisNotes" && !value) continue;
      lines.push(`- **${key}:** ${value}`);
    }
    lines.push("");
  }

  if (Array.isArray(caseData?.thoughtRecords) && caseData.thoughtRecords.length > 0) {
    lines.push("## Thought Records");
    for (const record of caseData.thoughtRecords as Record<string, unknown>[]) {
      lines.push(`### ${record.id ?? "Record"}`);
      if (record.situation) lines.push(`- **Situation:** ${record.situation}`);
      if (record.thoughts) lines.push(`- **Thoughts:** ${(record.thoughts as string[]).join("; ")}`);
      if (record.emotions) {
        const emotions = record.emotions as Array<{ emotion: string; value0to100?: number }>;
        lines.push(`- **Emotions:** ${emotions.map((e) => `${e.emotion} (${e.value0to100 ?? "?"}/100)`).join(", ")}`);
      }
      if (record.bodyReactions) lines.push(`- **Body:** ${(record.bodyReactions as string[]).join("; ")}`);
      if (record.behavior) lines.push(`- **Behavior:** ${record.behavior}`);
    }
    lines.push("");
  }

  lines.push("## Conversation");
  lines.push("");
  for (const msg of messages) {
    const role = msg.role === "bot" ? "**Bot**" : msg.role === "user" ? "**User**" : `**${msg.role}**`;
    lines.push(`${role}: ${msg.text}`);
    lines.push("");
  }

  return lines.join("\n");
}

async function exportSession(db: FirebaseFirestore.Firestore, uid: string, sessionId: string, format: string) {
  const doc = await db.doc(`users/${uid}/sessions/${sessionId}`).get();
  if (!doc.exists) {
    console.error(`Session ${sessionId} not found for uid: ${uid}`);
    process.exit(1);
  }

  const data = { id: doc.id, ...doc.data() };
  const output = format === "md" ? buildMarkdown(data as Record<string, unknown>, sessionId, uid) : JSON.stringify(data, null, 2);
  const ext = format === "md" ? "md" : "json";
  const filename = `session-${sessionId}.${ext}`;
  fs.writeFileSync(filename, output, "utf8");
  console.log(`Exported to ${filename}`);
}

async function searchSessions(db: FirebaseFirestore.Firestore, uid: string, query: string) {
  const sessionsRef = db.collection(`users/${uid}/sessions`);
  const snapshot = await sessionsRef.orderBy("clientUpdatedAt", "desc").limit(50).get();
  const lower = query.toLowerCase();

  const matches = snapshot.docs.filter((doc) => {
    const data = doc.data();
    const text = JSON.stringify(data).toLowerCase();
    return text.includes(lower);
  });

  if (matches.length === 0) {
    console.log(`No sessions matching "${query}" for uid: ${uid}`);
    return;
  }

  console.log(`\nFound ${matches.length} sessions matching "${query}":\n`);
  for (const doc of matches) {
    const data = doc.data();
    const meta = data.sessionContext?.meta;
    console.log(`  ${doc.id}  ${formatTimestamp(data.clientUpdatedAt)}  stage=${meta?.stage ?? "START"}  msgs=${meta?.messageCount ?? 0}`);
  }
  console.log();
}

async function main() {
  const args = process.argv.slice(2);
  const [command, uid, ...rest] = args;

  if (!command || !uid) {
    console.log(`
Usage:
  npx ts-node src/cli.ts list <uid>
  npx ts-node src/cli.ts get <uid> <sessionId>
  npx ts-node src/cli.ts export <uid> <sessionId> [--format json|md]
  npx ts-node src/cli.ts search <uid> <query>
`);
    process.exit(1);
  }

  const db = initFirebase();

  switch (command) {
    case "list":
      await listSessions(db, uid);
      break;
    case "get":
      if (!rest[0]) {
        console.error("Usage: cli.ts get <uid> <sessionId>");
        process.exit(1);
      }
      await getSession(db, uid, rest[0]);
      break;
    case "export": {
      if (!rest[0]) {
        console.error("Usage: cli.ts export <uid> <sessionId> [--format json|md]");
        process.exit(1);
      }
      const formatFlag = rest.indexOf("--format");
      const format = formatFlag >= 0 ? (rest[formatFlag + 1] ?? "json") : "json";
      await exportSession(db, uid, rest[0], format);
      break;
    }
    case "search":
      if (!rest.join(" ")) {
        console.error("Usage: cli.ts search <uid> <query>");
        process.exit(1);
      }
      await searchSessions(db, uid, rest.join(" "));
      break;
    default:
      console.error(`Unknown command: ${command}`);
      process.exit(1);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
