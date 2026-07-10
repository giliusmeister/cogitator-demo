import { useEffect, useRef, useState } from "react";
import type { User } from "firebase/auth";
import { onAuthStateChanged, signOut } from "firebase/auth";
import type { AppAiProvider } from "../ai/models";
import type { ChatMessage, SessionContext } from "../cbt/sessionContext";
import type { UiLanguage } from "../i18n/ui";
import type { WorkflowStep } from "../workflow/steps";
import type {
  PersistedSessionRecord,
  SavedSessionListItem,
} from "../firebase/sessionRepository";
import { getUiCopy } from "../i18n/ui";
import { firebaseAuth, isFirebaseConfigured } from "../firebase/client";
import {
  authenticateWithEmailPassword,
  getSavedFirebaseEmail,
} from "../firebase/authService";
import {
  listSavedSessions,
  loadSavedSession,
  saveSessionSnapshot,
} from "../firebase/sessionRepository";
import { useFirebaseReachability } from "./useFirebaseReachability";

interface FirebaseSessionPanelProps {
  provider: AppAiProvider;
  language: UiLanguage;
  sessionId: string;
  currentWorkflowStep: WorkflowStep;
  sessionContext: SessionContext;
  messages: ChatMessage[];
  summaryMarkdown: string;
  saveVersion: number;
  history: Array<{
    sessionContext: SessionContext;
    messages: ChatMessage[];
    summaryMarkdown: string;
  }>;
  historyIndex: number;
  isBusy: boolean;
  onRestoreSession: (session: PersistedSessionRecord) => void;
}

type SaveState = "idle" | "saving" | "saved" | "error";
type PendingSavePayload = Parameters<typeof saveSessionSnapshot>[0] & { saveVersion: number };

function getSaveLabel(saveState: SaveState, language: UiLanguage) {
  const copy = getUiCopy(language);

  if (saveState === "saving") {
    return copy.firebaseSaving;
  }

  if (saveState === "saved") {
    return copy.firebaseSaved;
  }

  if (saveState === "error") {
    return copy.firebaseError;
  }

  return copy.firebaseIdle;
}

function getDefaultAuthErrorMessage(language: UiLanguage) {
  if (language === "en") {
    return "Failed to sign in with email and password.";
  }

  return "Не удалось войти по email и паролю.";
}

function getConnectionLabel(params: {
  isConfigured: boolean;
  hasUser: boolean;
  isChecking: boolean;
  isReachable: boolean;
  language: UiLanguage;
}) {
  const copy = getUiCopy(params.language);

  if (!params.isConfigured || !params.hasUser) {
    return copy.noneYet;
  }

  if (params.isChecking) {
    return copy.firebaseConnectionChecking;
  }

  return params.isReachable ? copy.firebaseConnectionOk : copy.firebaseConnectionIssue;
}

export function FirebaseSessionPanel({
  provider,
  language,
  sessionId,
  currentWorkflowStep,
  sessionContext,
  messages,
  summaryMarkdown,
  saveVersion,
  history,
  historyIndex,
  isBusy,
  onRestoreSession,
}: FirebaseSessionPanelProps) {
  const [user, setUser] = useState<User | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [saveError, setSaveError] = useState<string | undefined>(undefined);
  const [savedSessions, setSavedSessions] = useState<SavedSessionListItem[]>([]);
  const [isLoadingSessions, setIsLoadingSessions] = useState(false);
  const [authEmail, setAuthEmail] = useState(() => getSavedFirebaseEmail());
  const [authPassword, setAuthPassword] = useState("");
  const [isAuthBusy, setIsAuthBusy] = useState(false);
  const lastSavedVersionRef = useRef(0);
  const inFlightVersionRef = useRef(0);
  const pendingSaveRef = useRef<PendingSavePayload | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const copy = getUiCopy(language);
  const canSync = Boolean(isFirebaseConfigured && user);
  const { firebaseReachable, isCheckingFirebase } = useFirebaseReachability(
    user?.uid,
    canSync && !isBusy,
  );

  function clearPendingSaveTimer() {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
  }

  function schedulePendingSave(delayMs = 400) {
    if (saveTimerRef.current !== null) {
      return;
    }

    saveTimerRef.current = window.setTimeout(async () => {
      saveTimerRef.current = null;

      const nextSave = pendingSaveRef.current;
      if (!nextSave) {
        return;
      }

      if (isBusy || inFlightVersionRef.current !== 0) {
        schedulePendingSave();
        return;
      }

      if (lastSavedVersionRef.current >= nextSave.saveVersion) {
        if (pendingSaveRef.current?.saveVersion === nextSave.saveVersion) {
          pendingSaveRef.current = null;
        }
        return;
      }

      inFlightVersionRef.current = nextSave.saveVersion;
      setSaveState("saving");
      setSaveError(undefined);

      try {
        const { saveVersion: _saveVersion, ...payload } = nextSave;
        await saveSessionSnapshot(payload);
        lastSavedVersionRef.current = nextSave.saveVersion;
        if (pendingSaveRef.current?.saveVersion === nextSave.saveVersion) {
          pendingSaveRef.current = null;
        }
        setSaveState("saved");
      } catch (error) {
        setSaveState("error");
        setSaveError(
          error instanceof Error ? error.message : "Failed to save the session.",
        );
      } finally {
        if (inFlightVersionRef.current === nextSave.saveVersion) {
          inFlightVersionRef.current = 0;
        }

        if (
          pendingSaveRef.current &&
          lastSavedVersionRef.current < pendingSaveRef.current.saveVersion
        ) {
          schedulePendingSave();
        }
      }
    }, delayMs);
  }

  useEffect(() => {
    if (!firebaseAuth) {
      return;
    }

    return onAuthStateChanged(firebaseAuth, (nextUser) => {
      setUser(nextUser);
      setSaveError(undefined);
      setSaveState("idle");
      lastSavedVersionRef.current = 0;
      inFlightVersionRef.current = 0;
      pendingSaveRef.current = null;
      clearPendingSaveTimer();
    });
  }, []);

  async function refreshSavedSessions(currentUser: User) {
    setIsLoadingSessions(true);
    setSaveError(undefined);

    try {
      const items = await listSavedSessions(currentUser.uid);
      setSavedSessions(items);
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "Failed to load saved sessions.",
      );
    } finally {
      setIsLoadingSessions(false);
    }
  }

  useEffect(() => {
    if (!canSync || !user || saveVersion <= 0) {
      pendingSaveRef.current = null;
      clearPendingSaveTimer();
      return;
    }

    if (isBusy) {
      return;
    }

    if (lastSavedVersionRef.current >= saveVersion) {
      return;
    }

    pendingSaveRef.current = {
      saveVersion,
      sessionId,
      ownerUid: user.uid,
      provider,
      currentWorkflowStep,
      sessionContext,
      messages,
      summaryMarkdown,
      history,
      historyIndex,
    };
    schedulePendingSave();
  }, [
    canSync,
    currentWorkflowStep,
    messages,
    provider,
    saveVersion,
    sessionContext,
    sessionId,
    summaryMarkdown,
    user,
    history,
    historyIndex,
    isBusy,
  ]);

  useEffect(() => () => {
    clearPendingSaveTimer();
  }, []);

  useEffect(() => {
    if (!canSync || !user) {
      setSavedSessions([]);
      return;
    }

    if (isBusy) {
      return;
    }

    void refreshSavedSessions(user);
  }, [canSync, isBusy, user]);

  async function handleEmailPasswordAuth() {
    const email = authEmail.trim();
    const password = authPassword;

    if (!email || !password) {
      setSaveError(copy.firebaseNeedCredentials);
      return;
    }

    setIsAuthBusy(true);
    setSaveError(undefined);

    try {
      await authenticateWithEmailPassword({
        email,
        password,
        mode: "signIn",
      });
      setAuthPassword("");
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : getDefaultAuthErrorMessage(language),
      );
    } finally {
      setIsAuthBusy(false);
    }
  }

  async function handleSignOut() {
    if (!firebaseAuth) {
      return;
    }

    await signOut(firebaseAuth);
    setSaveState("idle");
    setSavedSessions([]);
  }

  async function handleRestoreSession(targetSessionId: string) {
    if (!user) {
      return;
    }

    setIsLoadingSessions(true);
    setSaveError(undefined);

    try {
      const savedSession = await loadSavedSession(user.uid, targetSessionId);
      if (!savedSession) {
        throw new Error("Сессия не найдена в Firebase.");
      }

      onRestoreSession(savedSession);
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "Failed to restore the session.",
      );
    } finally {
      setIsLoadingSessions(false);
    }
  }

  return (
    <section className="panel side-section">
      <h3>{copy.firebase}</h3>
      <div className="meta-list">
        <div>{copy.sessionId}: {sessionId}</div>
        <div>
          {copy.sdkStatus}: {isFirebaseConfigured ? copy.sdkReady : copy.sdkWaiting}
        </div>
        <div>{copy.user}: {user?.email ?? copy.unauthorized}</div>
        <div>
          {copy.firebaseConnection}: {getConnectionLabel({
            isConfigured: isFirebaseConfigured,
            hasUser: Boolean(user),
            isChecking: isCheckingFirebase,
            isReachable: firebaseReachable,
            language,
          })}
        </div>
        <div>{getSaveLabel(saveState, language)}</div>
        <div>{language === "en" ? "Snapshots" : "Снапшоты"}: {history.length}</div>
      </div>
      {!isFirebaseConfigured ? (
        <p style={{ color: "#4f5b70" }}>{copy.firebaseNeedConfig}</p>
      ) : null}
      {saveError ? (
        <p style={{ color: "#9f2a2a" }}>{copy.error}: {saveError}</p>
      ) : null}
      {!user ? (
        <div className="field-grid" style={{ marginTop: 14 }}>
          <input
            type="email"
            className="text-input"
            placeholder={copy.authEmail}
            value={authEmail}
            onChange={(event) => setAuthEmail(event.target.value)}
            autoComplete="email"
            disabled={!isFirebaseConfigured || isAuthBusy}
          />
          <input
            type="password"
            className="text-input"
            placeholder={copy.authPassword}
            value={authPassword}
            onChange={(event) => setAuthPassword(event.target.value)}
            autoComplete="current-password"
            disabled={!isFirebaseConfigured || isAuthBusy}
          />
          <div style={{ color: "#4f5b70", fontSize: "0.92rem" }}>{copy.firebaseAuthHint}</div>
          <div className="button-row">
            <button
              type="button"
              className="button"
              onClick={() => void handleEmailPasswordAuth()}
              disabled={!isFirebaseConfigured || isAuthBusy}
            >
              {copy.signIn}
            </button>
          </div>
        </div>
      ) : (
        <div className="button-row" style={{ marginTop: 14 }}>
          <button
            type="button"
            className="button button-secondary"
            onClick={() => void handleSignOut()}
          >
            {copy.signOut}
          </button>
        </div>
      )}
      {canSync ? (
        <div style={{ marginTop: 14 }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 8,
            }}
          >
            <strong>{copy.firebaseSavedSessions}</strong>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => user && void refreshSavedSessions(user)}
              disabled={isLoadingSessions}
            >
              {copy.firebaseRefresh}
            </button>
          </div>
          {isLoadingSessions ? (
            <div>{copy.firebaseLoading}</div>
          ) : savedSessions.length === 0 ? (
            <div style={{ color: "#4f5b70" }}>{copy.firebaseNoSessions}</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 220, overflowY: "auto" }}>
              {savedSessions.map((item) => (
                <button
                  key={item.sessionId}
                  type="button"
                  className="button button-secondary"
                  onClick={() => void handleRestoreSession(item.sessionId)}
                  style={{ justifyContent: "flex-start", textAlign: "left" }}
                >
                  {item.sessionId} · {item.stage} · {item.messageCount} · {item.snapshotCount}
                </button>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}
