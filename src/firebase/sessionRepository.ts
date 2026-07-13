import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import type { AppAiProvider } from "../ai/models";
import type { ChatMessage, SessionContext } from "../cbt/sessionContext";
import { createEmptySlotState } from "../cbt/slotModel";
import type { WorkflowStep } from "../workflow/steps";
import { firebaseDb } from "./client";

type SessionRuntime = SessionContext["runtime"];

export interface PersistedSessionSnapshot {
  sessionContext: SessionContext;
  messages: ChatMessage[];
  summaryMarkdown: string;
}

export interface PersistedSessionRecord {
  sessionId: string;
  ownerUid: string;
  provider?: AppAiProvider;
  currentWorkflowStep?: WorkflowStep;
  sessionContext: SessionContext;
  messages: ChatMessage[];
  summaryMarkdown: string;
  history?: PersistedSessionSnapshot[];
  historyIndex?: number;
  snapshotCount?: number;
  clientUpdatedAt?: string;
}

interface SaveSessionInput {
  sessionId: string;
  ownerUid: string;
  provider: AppAiProvider;
  currentWorkflowStep: WorkflowStep;
  sessionContext: SessionContext;
  messages: ChatMessage[];
  summaryMarkdown: string;
  history: PersistedSessionSnapshot[];
  historyIndex: number;
}

interface StoredSessionSnapshot {
  sessionContext: Omit<SessionContext, "runtime">;
  runtime?: SessionRuntime;
  messages: ChatMessage[];
  summaryMarkdown: string;
}

interface StoredSessionRecord extends Omit<PersistedSessionRecord, "sessionContext" | "history"> {
  sessionContext: Omit<SessionContext, "runtime">;
  runtime?: SessionRuntime;
  history?: StoredSessionSnapshot[];
}

export interface SavedSessionListItem {
  sessionId: string;
  clientUpdatedAt?: string;
  messageCount: number;
  stage: SessionContext["meta"]["stage"];
  snapshotCount: number;
  currentWorkflowStep?: WorkflowStep;
}

function sanitizeForFirestore<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .map((item) => sanitizeForFirestore(item))
      .filter((item) => item !== undefined) as T;
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, item]) => item !== undefined)
        .map(([key, item]) => [key, sanitizeForFirestore(item)]),
    ) as T;
  }

  return value;
}

function assertFirebaseConfigured() {
  if (!firebaseDb) {
    throw new Error("Firebase не настроен. Заполните VITE_FIREBASE_* в .env.");
  }

  return firebaseDb;
}

function getSessionsCollection(ownerUid: string) {
  return collection(assertFirebaseConfigured(), "users", ownerUid, "sessions");
}

function getSessionRef(ownerUid: string, sessionId: string) {
  return doc(assertFirebaseConfigured(), "users", ownerUid, "sessions", sessionId);
}

function separateRuntime(sessionContext: SessionContext): {
  sessionContext: Omit<SessionContext, "runtime">;
  runtime: SessionRuntime;
} {
  const { runtime, ...persistedContext } = sessionContext;
  return {
    sessionContext: persistedContext,
    runtime,
  };
}

function attachRuntime(
  sessionContext: Omit<SessionContext, "runtime">,
  runtime?: SessionRuntime,
): SessionContext {
  return {
    ...sessionContext,
    runtime: {
      intake: {
        thoughtInquiryCount: runtime?.intake.thoughtInquiryCount ?? 0,
        thoughtStatus: runtime?.intake.thoughtStatus ?? "unknown",
        emotionClarificationNeeded: runtime?.intake.emotionClarificationNeeded ?? false,
        rawStatements: runtime?.intake.rawStatements ?? [],
        slotState: runtime?.intake.slotState ?? createEmptySlotState(),
      },
      cognitiveEvaluation: {
        completedThoughtIds: runtime?.cognitiveEvaluation.completedThoughtIds ?? [],
        selectedThoughtId: runtime?.cognitiveEvaluation.selectedThoughtId,
      },
      beliefWork: {
        selectedThoughtId: runtime?.beliefWork.selectedThoughtId,
        selectedBeliefId: runtime?.beliefWork.selectedBeliefId,
        downwardArrowAttemptCount: runtime?.beliefWork.downwardArrowAttemptCount ?? 0,
        beliefTypeConfirmed: runtime?.beliefWork.beliefTypeConfirmed ?? false,
        beliefTextAttemptCount: runtime?.beliefWork.beliefTextAttemptCount ?? 0,
        beliefTypeAttemptCount: runtime?.beliefWork.beliefTypeAttemptCount ?? 0,
        beliefConfidenceBeforeAttemptCount: runtime?.beliefWork.beliefConfidenceBeforeAttemptCount ?? 0,
        beliefConfidenceAfterAttemptCount: runtime?.beliefWork.beliefConfidenceAfterAttemptCount ?? 0,
        beliefEvidenceForAttemptCount: runtime?.beliefWork.beliefEvidenceForAttemptCount ?? 0,
        beliefEvidenceAgainstAttemptCount: runtime?.beliefWork.beliefEvidenceAgainstAttemptCount ?? 0,
        beliefAlternativesAttemptCount: runtime?.beliefWork.beliefAlternativesAttemptCount ?? 0,
        beliefAdvantagesAttemptCount: runtime?.beliefWork.beliefAdvantagesAttemptCount ?? 0,
        beliefDisadvantagesAttemptCount: runtime?.beliefWork.beliefDisadvantagesAttemptCount ?? 0,
        completedBeliefIds: runtime?.beliefWork.completedBeliefIds ?? [],
      },
    },
  };
}

function serializeSnapshot(snapshot: PersistedSessionSnapshot): StoredSessionSnapshot {
  const separated = separateRuntime(snapshot.sessionContext);
  return {
    ...snapshot,
    sessionContext: separated.sessionContext,
    runtime: separated.runtime,
  };
}

function deserializeSnapshot(snapshot: StoredSessionSnapshot): PersistedSessionSnapshot {
  return {
    ...snapshot,
    sessionContext: attachRuntime(snapshot.sessionContext, snapshot.runtime),
  };
}

export async function checkFirebaseReachable(ownerUid: string) {
  await getDoc(getSessionRef(ownerUid, "__reachability__"));
}

function estimateDocumentSizeBytes(doc: unknown): number {
  return new TextEncoder().encode(JSON.stringify(doc)).length;
}

const FIRESTORE_DOC_SIZE_LIMIT = 1024 * 1024; // 1 MB

export async function saveSessionSnapshot({
  sessionId,
  ownerUid,
  provider,
  currentWorkflowStep,
  sessionContext,
  messages,
  summaryMarkdown,
  history,
  historyIndex,
}: SaveSessionInput) {
  const sessionRef = getSessionRef(ownerUid, sessionId);
  const separated = separateRuntime(sessionContext);

  const docData = sanitizeForFirestore({
    sessionId,
    ownerUid,
    provider,
    currentWorkflowStep,
    sessionContext: separated.sessionContext,
    runtime: separated.runtime,
    messages,
    summaryMarkdown,
    history: history.map(serializeSnapshot),
    historyIndex,
    snapshotCount: history.length,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    clientUpdatedAt: new Date().toISOString(),
  });

  const estimatedSize = estimateDocumentSizeBytes(docData);
  if (estimatedSize > FIRESTORE_DOC_SIZE_LIMIT) {
    const sizeMB = (estimatedSize / (1024 * 1024)).toFixed(2);
    console.warn(
      `Firestore document too large: ~${sizeMB} MB (limit 1 MB). ` +
      `History has ${history.length} snapshots. Consider pruning old snapshots.`,
    );
  }

  await setDoc(sessionRef, docData, { merge: true });
}

export async function listSavedSessions(ownerUid: string): Promise<SavedSessionListItem[]> {
  const sessionsRef = getSessionsCollection(ownerUid);
  const sessionsQuery = query(sessionsRef, orderBy("clientUpdatedAt", "desc"), limit(20));
  const snapshot = await getDocs(sessionsQuery);

  return snapshot.docs.map((item) => {
    const data = item.data() as Partial<PersistedSessionRecord> & {
      sessionContext?: SessionContext;
      messages?: ChatMessage[];
    };

    return {
      sessionId: item.id,
      clientUpdatedAt: data.clientUpdatedAt,
      messageCount: data.sessionContext?.meta.messageCount ?? data.messages?.length ?? 0,
      stage: data.sessionContext?.meta.stage ?? "START",
      snapshotCount: data.snapshotCount ?? data.history?.length ?? 0,
      currentWorkflowStep: data.currentWorkflowStep,
    };
  });
}

export async function loadSavedSession(
  ownerUid: string,
  sessionId: string,
): Promise<PersistedSessionRecord | undefined> {
  const sessionRef = getSessionRef(ownerUid, sessionId);
  const snapshot = await getDoc(sessionRef);
  if (!snapshot.exists()) {
    return undefined;
  }

  const data = snapshot.data() as StoredSessionRecord;
  return {
    ...data,
    sessionId: data.sessionId || snapshot.id,
    ownerUid,
    sessionContext: attachRuntime(data.sessionContext, data.runtime),
    messages: data.messages,
    history: Array.isArray(data.history)
      ? data.history.map(deserializeSnapshot)
      : undefined,
  };
}

