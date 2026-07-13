import { create } from "zustand";
import { extractWithAi } from "../ai/aiClient";
import type { AiTransportMode, AppAiProvider } from "../ai/models";
import {
  buildCrisisResponse,
  detectRiskSignals,
  hasCriticalRisk,
  updateRisksFromMessage,
} from "../cbt/riskChecker";
import {
  type ChatMessage,
  type DialogueDecision,
  type SessionContext,
  type TherapistSummaryInput,
} from "../cbt/sessionContext";
import { orderedBeliefWorkStages } from "../cbt/stages";
import {
  buildLegacyBridge,
  buildLegacyQuestion,
  createInitialLegacySessionContext,
  decideLegacyNextStep,
  extractLegacySessionPatch,
  getLegacyMissingFields,
  mergeLegacySessionContext,
} from "../dialogue-core/legacySessionRuntime";
import {
  syncCaseV3FromSessionContext,
  stripLegacyDuplicationFields,
} from "../cbt/caseModelV3Runtime";
import {
  buildNextThoughtCycleContext,
  hasMoreThoughtsToEvaluate,
} from "../dialogues/cognitive-evaluation/runtime";
import { prepareCognitiveEvaluationContext } from "../dialogues/cognitive-evaluation/definition";
import {
  buildAdaptiveThoughtClarificationQuestion,
  buildUsefulnessClarificationQuestion,
} from "../dialogues/cognitive-evaluation/questions";
import {
  buildAdaptiveBeliefClarificationQuestion,
  buildBeliefHomeworkClarificationQuestion,
} from "../dialogues/belief-work/questions";
import { prepareBeliefWorkContext } from "../dialogues/belief-work/definition";
import {
  extractSlotStateUpdate,
} from "../dialogues/cbt-intake/runtime";
import type { DialogueId } from "../dialogues";
import { dialogueRegistry } from "../dialogues";
import type {
  PersistedSessionRecord,
  PersistedSessionSnapshot,
} from "../firebase/sessionRepository";
import { defaultUiLanguage, type UiLanguage } from "../i18n/ui";
import { getDefaultAiTransportMode } from "../services/aiService";
import { mergeDeep } from "../utils/jsonPatch";
import { buildTherapistSummary, repairSessionContextForSummary } from "../utils/summary";
import { estimateTokens } from "../utils/tokenEstimate";
import type { WorkflowStep } from "../workflow/steps";
import {
  createMessage,
  createSessionId,
  isSessionPristine,
  uniqueStrings,
} from "./sessionStoreHelpers";

interface SessionSnapshot {
  sessionContext: SessionContext;
  messages: ChatMessage[];
  summaryMarkdown: string;
}

interface SessionStoreState {
  provider: AppAiProvider;
  aiTransport: AiTransportMode;
  uiLanguage: UiLanguage;
  sessionId: string;
  currentWorkflowStep: WorkflowStep;
  sessionContext: SessionContext;
  messages: ChatMessage[];
  summaryMarkdown: string;
  saveVersion: number;
  history: SessionSnapshot[];
  historyIndex: number;
  replaySourceHistory?: SessionSnapshot[];
  replaySourceSessionId?: string;
  isBusy: boolean;
  error?: string;
  setUiLanguage: (language: UiLanguage) => void;
  sendMessage: (message: string) => Promise<void>;
  restartThoughtRecord: () => void;
  openCognitiveEvaluation: () => void;
  openBeliefWork: () => void;
  openBehavioralExperiment: () => void;
  openDownwardArrow: () => void;
  openConsolidation: () => void;
  resetSession: () => void;
  restoreSession: (session: PersistedSessionRecord) => void;
  goToPreviousSnapshot: () => void;
  goToNextSnapshot: () => void;
  goToSnapshot: (index: number) => void;
  reprocessNextStep: () => void;
}

function cloneSnapshotValue<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function createSnapshot(
  sessionContext: SessionContext,
  messages: ChatMessage[],
  summaryMarkdown: string,
): SessionSnapshot {
  return {
    sessionContext: cloneSnapshotValue(sessionContext),
    messages: cloneSnapshotValue(messages),
    summaryMarkdown,
  };
}

function fromPersistedSnapshot(snapshot: PersistedSessionSnapshot): SessionSnapshot {
  return createSnapshot(
    snapshot.sessionContext,
    snapshot.messages,
    snapshot.summaryMarkdown,
  );
}

function snapshotKey(snapshot: SessionSnapshot) {
  return JSON.stringify({
    sessionContext: snapshot.sessionContext,
    messages: snapshot.messages,
    summaryMarkdown: snapshot.summaryMarkdown,
  });
}

function isCanonicalSnapshotNewer(candidate: SessionSnapshot, baseline: SessionSnapshot) {
  const candidateMessageCount = candidate.sessionContext.meta.messageCount ?? 0;
  const baselineMessageCount = baseline.sessionContext.meta.messageCount ?? 0;

  if (candidateMessageCount !== baselineMessageCount) {
    return candidateMessageCount > baselineMessageCount;
  }

  const candidateProtocols = candidate.sessionContext.caseDataV3.progress.completedProtocols.length;
  const baselineProtocols = baseline.sessionContext.caseDataV3.progress.completedProtocols.length;

  if (candidateProtocols !== baselineProtocols) {
    return candidateProtocols > baselineProtocols;
  }

  return candidate.sessionContext.meta.stage === "END" && baseline.sessionContext.meta.stage !== "END";
}

export function resolveRestoredSession(
  session: PersistedSessionRecord,
) {
  const restoredHistory =
    Array.isArray(session.history) && session.history.length > 0
      ? session.history.map(fromPersistedSnapshot)
      : [createSnapshot(session.sessionContext, session.messages, session.summaryMarkdown)];
  const boundedIndex =
    typeof session.historyIndex === "number" &&
    session.historyIndex >= 0 &&
    session.historyIndex < restoredHistory.length
      ? session.historyIndex
      : restoredHistory.length - 1;
  const indexedSnapshot = restoredHistory[boundedIndex];
  const canonicalSnapshot = createSnapshot(
    session.sessionContext,
    session.messages,
    session.summaryMarkdown,
  );
  const canonicalIndex = restoredHistory.findIndex(
    (snapshot) => snapshotKey(snapshot) === snapshotKey(canonicalSnapshot),
  );

  if (canonicalIndex >= 0) {
    return {
      restoredHistory,
      restoredIndex: canonicalIndex,
      currentSnapshot: restoredHistory[canonicalIndex],
    };
  }

  if (isCanonicalSnapshotNewer(canonicalSnapshot, indexedSnapshot)) {
    const nextHistory = [...restoredHistory, canonicalSnapshot];
    return {
      restoredHistory: nextHistory,
      restoredIndex: nextHistory.length - 1,
      currentSnapshot: canonicalSnapshot,
    };
  }

  return {
    restoredHistory,
    restoredIndex: boundedIndex,
    currentSnapshot: indexedSnapshot,
  };
}

function pushSnapshot(
  history: SessionSnapshot[],
  historyIndex: number,
  snapshot: SessionSnapshot,
) {
  const nextHistory = history.slice(0, historyIndex + 1);
  nextHistory.push(snapshot);

  return {
    history: nextHistory,
    historyIndex: nextHistory.length - 1,
  };
}

function buildAiInput(
  provider: AppAiProvider,
  aiTransport: AiTransportMode,
  uiLanguage: UiLanguage,
  sessionContext: SessionContext,
  messages: ChatMessage[],
  latestUserMessage?: string,
): TherapistSummaryInput {
  return {
    provider,
    aiTransport,
    uiLanguage,
    sessionContext,
    messages,
    latestUserMessage,
  };
}

function getDialogueIdForStep(step: WorkflowStep): DialogueId {
  return step;
}

export function inferWorkflowStep(sessionContext: SessionContext): WorkflowStep {
  if (sessionContext.meta.stage === "END") {
    const completedProtocols = new Set(sessionContext.caseDataV3.progress.completedProtocols ?? []);

    if (completedProtocols.has("BeliefWork")) {
      return "belief-work";
    }

    if (completedProtocols.has("ThoughtEvaluation")) {
      return "cognitive-evaluation";
    }

    return "thought-record";
  }

  // Auto-discover protocol from registry by checking which definition's stages contain the current stage
  for (const [id, definition] of Object.entries(dialogueRegistry)) {
    if (definition.orderedStages.includes(sessionContext.meta.stage)) {
      return id as WorkflowStep;
    }
  }

  return "thought-record";
}

export function inferResumeWorkflowStep(sessionContext: SessionContext): WorkflowStep {
  if (sessionContext.meta.stage !== "END") {
    return inferWorkflowStep(sessionContext);
  }

  const completedProtocols = new Set(sessionContext.caseDataV3.progress.completedProtocols ?? []);

  if (completedProtocols.has("BeliefWork")) {
    return "belief-work";
  }

  if (completedProtocols.has("ThoughtEvaluation")) {
    return "belief-work";
  }

  if (completedProtocols.has("ThoughtRecord")) {
    return "cognitive-evaluation";
  }

  return "thought-record";
}

function hasStageProgress(
  dialogueId: DialogueId,
  before: SessionContext,
  after: SessionContext,
  stage: SessionContext["meta"]["stage"],
) {
  const beforeMissing = getLegacyMissingFields(dialogueId, before, stage);
  const afterMissing = getLegacyMissingFields(dialogueId, after, stage);
  return beforeMissing.join("|") !== afterMissing.join("|");
}

function buildGentleRefocusPrefix(language: UiLanguage) {
  return language === "en"
    ? "Thank you, I hear you. To keep the thread of the conversation, I'll ask one more clarifying question."
    : "Спасибо, я вас слышу. Чтобы не потерять нить разговора, задам еще один уточняющий вопрос.";
}

function buildAdaptiveClarificationQuestion(
  dialogueId: DialogueId,
  previousContext: SessionContext,
  language: UiLanguage,
) {
  if (dialogueId === "cognitive-evaluation" && previousContext.meta.stage === "USEFULNESS_CHECK") {
    return buildUsefulnessClarificationQuestion(previousContext, language);
  }

  if (dialogueId === "cognitive-evaluation" && previousContext.meta.stage === "ADAPTIVE_THOUGHT") {
    return buildAdaptiveThoughtClarificationQuestion(previousContext, language);
  }

  if (dialogueId === "belief-work" && previousContext.meta.stage === "ADAPTIVE_BELIEF") {
    return buildAdaptiveBeliefClarificationQuestion(previousContext, language);
  }

  if (dialogueId === "belief-work" && previousContext.meta.stage === "BELIEF_HOMEWORK") {
    return buildBeliefHomeworkClarificationQuestion(previousContext, language);
  }

  return undefined;
}

export function buildBotReply(
  dialogueId: DialogueId,
  previousContext: SessionContext,
  nextContext: SessionContext,
  decision: DialogueDecision,
  language: UiLanguage,
) {
  const parts: string[] = [];
  const madeProgress = hasStageProgress(dialogueId, previousContext, nextContext, previousContext.meta.stage);

  if (decision.microSummary) {
    parts.push(decision.microSummary);
  }

  const bridge = buildLegacyBridge(dialogueId, previousContext.meta.stage, decision.nextStage, language);
  if (bridge) {
    parts.push(bridge);
  }

  if (!madeProgress && decision.nextStage === previousContext.meta.stage && !decision.microSummary) {
    parts.push(buildGentleRefocusPrefix(language));
  }

  parts.push(
    !madeProgress && decision.nextStage === previousContext.meta.stage
      ? buildAdaptiveClarificationQuestion(dialogueId, previousContext, language) ?? decision.suggestedQuestion
      : decision.suggestedQuestion,
  );
  return parts.filter(Boolean).join("\n\n");
}

function shouldAdvanceToNextThought(
  dialogueId: DialogueId,
  previousContext: SessionContext,
  decision: DialogueDecision,
) {
  return (
    dialogueId === "cognitive-evaluation" &&
    previousContext.meta.stage === "EMOTION_RECHECK" &&
    decision.nextStage === "BELIEF_BEFORE" &&
    hasMoreThoughtsToEvaluate(previousContext)
  );
}

function buildThoughtRecordStart(language: UiLanguage) {
  const nextContext = createInitialLegacySessionContext("thought-record");
  const nextMessages = [
    createMessage(
      "bot",
      buildLegacyQuestion("thought-record", nextContext, "START", [], language),
      "START",
    ),
  ];

  return {
    nextContext,
    nextMessages,
  };
}

function buildCognitiveEvaluationStart(
  sessionContext: SessionContext,
  language: UiLanguage,
) {
  const nextContext = prepareCognitiveEvaluationContext(sessionContext, {
    resetSelectedThought: true,
  });
  const nextMessages = [
    createMessage(
      "bot",
      buildLegacyQuestion(
        "cognitive-evaluation",
        nextContext,
        nextContext.meta.stage,
        getLegacyMissingFields("cognitive-evaluation", nextContext, nextContext.meta.stage),
        language,
      ),
      nextContext.meta.stage,
    ),
  ];

  return {
    nextContext,
    nextMessages,
  };
}

function buildBeliefWorkStart(
  sessionContext: SessionContext,
  language: UiLanguage,
) {
  const preparedContext = prepareBeliefWorkContext(sessionContext);
  const firstMissingStage = orderedBeliefWorkStages.find((stageId) =>
    getLegacyMissingFields("belief-work", preparedContext, stageId).length > 0,
  ) ?? "END";
  const nextContext = {
    ...preparedContext,
    meta: {
      ...preparedContext.meta,
      stage: firstMissingStage,
    },
  };
  const nextMessages = [
    createMessage(
      "bot",
      buildLegacyQuestion(
        "belief-work",
        nextContext,
        nextContext.meta.stage,
        getLegacyMissingFields("belief-work", nextContext, nextContext.meta.stage),
        language,
      ),
      nextContext.meta.stage,
    ),
  ];

  return {
    nextContext,
    nextMessages,
  };
}

function findReplayUserMessage(currentMessages: ChatMessage[], nextMessages: ChatMessage[]) {
  const appendedMessages = nextMessages.slice(currentMessages.length);
  return appendedMessages.find((message) => message.role === "user")?.text;
}

function runLocalDialogueTurn(
  dialogueId: DialogueId,
  sessionContext: SessionContext,
  messages: ChatMessage[],
  userText: string,
  uiLanguage: UiLanguage,
) {
  const trimmed = userText.trim();
  const previousPrompt = messages[messages.length - 1]?.text;
  const userMessage = createMessage("user", trimmed, sessionContext.meta.stage);
  const conversation = [...messages, userMessage];

  let nextContext = stripLegacyDuplicationFields(mergeDeep(
    sessionContext,
    extractLegacySessionPatch(dialogueId, sessionContext, trimmed, previousPrompt, uiLanguage),
  ));

  const detectedRiskSignals = detectRiskSignals(trimmed);
  const updatedRisks = updateRisksFromMessage(nextContext, trimmed);
  nextContext = {
    ...nextContext,
    risks: updatedRisks,
    unclearPoints:
      detectedRiskSignals.length > 0
        ? uniqueStrings([
            ...nextContext.unclearPoints,
            uiLanguage === "en"
              ? "Clarify the current relevance and intensity of risk."
              : "Уточнить актуальность и выраженность риска.",
          ])
        : nextContext.unclearPoints,
    meta: {
      ...nextContext.meta,
      messageCount: sessionContext.meta.messageCount + 1,
      estimatedInputTokens:
        sessionContext.meta.estimatedInputTokens + estimateTokens(trimmed),
    },
  };

  const updatedSlotState = extractSlotStateUpdate(sessionContext, trimmed);
  nextContext = {
    ...nextContext,
    runtime: {
      ...nextContext.runtime,
      intake: {
        ...nextContext.runtime.intake,
        slotState: updatedSlotState,
      },
    },
  };

  const pruningDef = dialogueRegistry[dialogueId as keyof typeof dialogueRegistry];
  if (pruningDef?.pruneClarificationNotes) {
    nextContext = {
      ...nextContext,
      unclearPoints: pruningDef.pruneClarificationNotes(nextContext).unclearPoints,
    };
  }

  if (hasCriticalRisk(nextContext)) {
    const crisisText = buildCrisisResponse(nextContext, uiLanguage);
    const crisisMessage = createMessage("system", crisisText, nextContext.meta.stage);
    return {
      sessionContext: nextContext,
      messages: [...conversation, crisisMessage],
    };
  }

  const decision = decideLegacyNextStep(dialogueId, nextContext, uiLanguage);
  if (shouldAdvanceToNextThought(dialogueId, nextContext, decision)) {
    nextContext = buildNextThoughtCycleContext(nextContext);
  }
  const completedStages =
    decision.nextStage !== nextContext.meta.stage &&
    !nextContext.meta.completedStages.includes(nextContext.meta.stage)
      ? [...nextContext.meta.completedStages, nextContext.meta.stage]
      : nextContext.meta.completedStages;

  nextContext = {
    ...nextContext,
    meta: {
      ...nextContext.meta,
      stage: decision.nextStage,
      completedStages,
    },
  };

  const botText = buildBotReply(dialogueId, sessionContext, nextContext, decision, uiLanguage);
  const botMessage = createMessage("bot", botText, decision.nextStage);
  const finalContext = syncCaseV3FromSessionContext({
    ...nextContext,
    meta: {
      ...nextContext.meta,
      estimatedOutputTokens:
        nextContext.meta.estimatedOutputTokens + estimateTokens(botText),
    },
  });

  return {
    sessionContext: finalContext,
    messages: [...conversation, botMessage],
  };
}
const defaultLanguage = defaultUiLanguage;
const initialState = buildThoughtRecordStart(defaultLanguage);
const initialSnapshot = createSnapshot(initialState.nextContext, initialState.nextMessages, "");

export const useSessionStore = create<SessionStoreState>((set, get) => ({
  provider: (import.meta.env.VITE_AI_PROVIDER as AppAiProvider) || "mock",
  aiTransport: getDefaultAiTransportMode(),
  uiLanguage: defaultLanguage,
  sessionId: createSessionId(),
  currentWorkflowStep: "thought-record",
  sessionContext: initialState.nextContext,
  messages: initialState.nextMessages,
  summaryMarkdown: "",
  saveVersion: 0,
  history: [initialSnapshot],
  historyIndex: 0,
  replaySourceHistory: undefined,
  replaySourceSessionId: undefined,
  isBusy: false,
  error: undefined,
  setUiLanguage: (language) =>
    set((state) => {
      if (!isSessionPristine(state.sessionContext, state.messages)) {
        return { uiLanguage: language };
      }

      const { nextContext, nextMessages } = buildThoughtRecordStart(language);
      return {
        uiLanguage: language,
        currentWorkflowStep: "thought-record",
        sessionContext: nextContext,
        messages: nextMessages,
        history: [createSnapshot(nextContext, nextMessages, "")],
        historyIndex: 0,
        replaySourceHistory: undefined,
        replaySourceSessionId: undefined,
      };
    }),
  sendMessage: async (message) => {
    const trimmed = message.trim();
    if (!trimmed) {
      return;
    }

    const { sessionContext, messages, currentWorkflowStep } = get();
    const activeDialogueId = getDialogueIdForStep(currentWorkflowStep);
    const userMessage = createMessage("user", trimmed, sessionContext.meta.stage);
    const conversation = [...messages, userMessage];

    set({
      messages: conversation,
      replaySourceHistory: undefined,
      replaySourceSessionId: undefined,
      isBusy: true,
      error: undefined,
    });

    try {
      const { provider, aiTransport, uiLanguage, saveVersion, history, historyIndex, summaryMarkdown } = get();
      const warnings: string[] = [];
      const previousPrompt = messages[messages.length - 1]?.text;
      const localContext = stripLegacyDuplicationFields(mergeDeep(
        sessionContext,
        extractLegacySessionPatch(activeDialogueId, sessionContext, trimmed, previousPrompt, uiLanguage),
      ));
      let nextContext = localContext;

      if (provider !== "mock") {
        try {
          const extraction = await extractWithAi(
            buildAiInput(provider, aiTransport, uiLanguage, nextContext, conversation, trimmed),
          );

          if (extraction.patch && typeof extraction.patch === "object") {
            nextContext = stripLegacyDuplicationFields(mergeDeep(nextContext, extraction.patch));
          }

          nextContext = stripLegacyDuplicationFields(mergeLegacySessionContext(
            activeDialogueId,
            sessionContext,
            localContext,
            nextContext,
            trimmed,
            sessionContext.meta.stage,
          ));
          nextContext = {
            ...nextContext,
            unclearPoints: Array.from(new Set([...nextContext.unclearPoints, ...(extraction.notes ?? [])])),
          };
        } catch (error) {
          warnings.push(
            error instanceof Error
              ? `AI extraction fallback: ${error.message}`
              : "AI extraction fallback",
          );
        }
      }

      const detectedRiskSignals = detectRiskSignals(trimmed);
      const updatedRisks = updateRisksFromMessage(nextContext, trimmed);
      nextContext = {
        ...nextContext,
        risks: updatedRisks,
        unclearPoints:
          detectedRiskSignals.length > 0
            ? uniqueStrings([
                ...nextContext.unclearPoints,
                uiLanguage === "en"
                  ? "Clarify the current relevance and intensity of risk."
                  : "Уточнить актуальность и выраженность риска.",
              ])
            : nextContext.unclearPoints,
        meta: {
          ...nextContext.meta,
          messageCount: sessionContext.meta.messageCount + 1,
          estimatedInputTokens:
            sessionContext.meta.estimatedInputTokens + estimateTokens(trimmed),
        },
      };

      const updatedSlotState = extractSlotStateUpdate(sessionContext, trimmed);
      nextContext = {
        ...nextContext,
        runtime: {
          ...nextContext.runtime,
          intake: {
            ...nextContext.runtime.intake,
            slotState: updatedSlotState,
          },
        },
      };

      const pruningDefinition = dialogueRegistry[activeDialogueId as keyof typeof dialogueRegistry];
      if (pruningDefinition?.pruneClarificationNotes) {
        nextContext = {
          ...nextContext,
          unclearPoints: pruningDefinition.pruneClarificationNotes(nextContext).unclearPoints,
        };
      }

      if (hasCriticalRisk(nextContext)) {
        const crisisText = buildCrisisResponse(nextContext, uiLanguage);
        const crisisMessage = createMessage("system", crisisText, nextContext.meta.stage);
        const nextMessages = [...conversation, crisisMessage];
        const syncedCrisisContext = syncCaseV3FromSessionContext(nextContext);
        const historyState = pushSnapshot(
          history,
          historyIndex,
          createSnapshot(syncedCrisisContext, nextMessages, summaryMarkdown),
        );

        set({
          sessionContext: syncedCrisisContext,
          messages: nextMessages,
          saveVersion: saveVersion + 1,
          history: historyState.history,
          historyIndex: historyState.historyIndex,
          isBusy: false,
          error: warnings[0],
        });
        return;
      }

      const decision = decideLegacyNextStep(activeDialogueId, nextContext, uiLanguage);
      if (shouldAdvanceToNextThought(activeDialogueId, nextContext, decision)) {
        nextContext = buildNextThoughtCycleContext(nextContext);
      }
      const completedStages =
        decision.nextStage !== nextContext.meta.stage &&
        !nextContext.meta.completedStages.includes(nextContext.meta.stage)
          ? [...nextContext.meta.completedStages, nextContext.meta.stage]
          : nextContext.meta.completedStages;

      nextContext = {
        ...nextContext,
        meta: {
          ...nextContext.meta,
          stage: decision.nextStage,
          completedStages,
        },
      };

      const botText = buildBotReply(activeDialogueId, sessionContext, nextContext, decision, uiLanguage);
      const botMessage = createMessage("bot", botText, decision.nextStage);
      const finalContext = syncCaseV3FromSessionContext({
        ...nextContext,
        meta: {
          ...nextContext.meta,
          estimatedOutputTokens:
            nextContext.meta.estimatedOutputTokens + estimateTokens(botText),
        },
      });
      const postProcessDefinition = dialogueRegistry[activeDialogueId as keyof typeof dialogueRegistry];
      const committedFinalContext = stripLegacyDuplicationFields(
        postProcessDefinition?.postProcessContext?.(finalContext) ?? finalContext,
      );
      const finalMessages = [...conversation, botMessage];
      const nextSummaryMarkdown = buildTherapistSummary(
        repairSessionContextForSummary(committedFinalContext),
        uiLanguage,
      );
      const historyState = pushSnapshot(
        history,
        historyIndex,
        createSnapshot(committedFinalContext, finalMessages, nextSummaryMarkdown),
      );
      set({
        sessionContext: committedFinalContext,
        messages: finalMessages,
        summaryMarkdown: nextSummaryMarkdown,
        saveVersion: saveVersion + 1,
        history: historyState.history,
        historyIndex: historyState.historyIndex,
        isBusy: false,
        error: warnings[0],
      });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : "Unknown error",
        isBusy: false,
      });
    }
  },
  restartThoughtRecord: () => {
    const { uiLanguage, provider } = get();
    const { nextContext, nextMessages } = buildThoughtRecordStart(uiLanguage);

    set({
      provider,
      uiLanguage,
      sessionId: createSessionId(),
      currentWorkflowStep: "thought-record",
      sessionContext: nextContext,
      messages: nextMessages,
      summaryMarkdown: "",
      saveVersion: 0,
      history: [createSnapshot(nextContext, nextMessages, "")],
      historyIndex: 0,
      replaySourceHistory: undefined,
      replaySourceSessionId: undefined,
      isBusy: false,
      error: undefined,
    });
  },
  openCognitiveEvaluation: () => {
    const { uiLanguage, sessionContext, summaryMarkdown, history, historyIndex } = get();
    const { nextContext, nextMessages } = buildCognitiveEvaluationStart(sessionContext, uiLanguage);
    const historyState = pushSnapshot(
      history,
      historyIndex,
      createSnapshot(nextContext, nextMessages, summaryMarkdown),
    );

    set({
      currentWorkflowStep: "cognitive-evaluation",
      sessionContext: nextContext,
      messages: nextMessages,
      history: historyState.history,
      historyIndex: historyState.historyIndex,
      replaySourceHistory: undefined,
      replaySourceSessionId: undefined,
      isBusy: false,
      error: undefined,
    });
  },
  openBeliefWork: () => {
    const { uiLanguage, sessionContext, summaryMarkdown, history, historyIndex } = get();
    const { nextContext, nextMessages } = buildBeliefWorkStart(sessionContext, uiLanguage);
    const historyState = pushSnapshot(
      history,
      historyIndex,
      createSnapshot(nextContext, nextMessages, summaryMarkdown),
    );

    set({
      currentWorkflowStep: "belief-work",
      sessionContext: nextContext,
      messages: nextMessages,
      history: historyState.history,
      historyIndex: historyState.historyIndex,
      replaySourceHistory: undefined,
      replaySourceSessionId: undefined,
      isBusy: false,
      error: undefined,
    });
  },
  openBehavioralExperiment: () => {
    const { sessionContext, messages, summaryMarkdown, history, historyIndex } = get();
    const nextContext: SessionContext = {
      ...sessionContext,
      meta: {
        ...sessionContext.meta,
        stage: "BE_THOUGHT_PICK",
        completedStages: [],
      },
    };
    const nextMessages: ChatMessage[] = [
      ...messages,
      createMessage("bot", "Давайте проведём поведенческий эксперимент. Какую мысль или убеждение вы хотите проверить?", "BE_THOUGHT_PICK"),
    ];
    const historyState = pushSnapshot(
      history,
      historyIndex,
      createSnapshot(nextContext, nextMessages, summaryMarkdown),
    );

    set({
      currentWorkflowStep: "behavioral-experiment",
      sessionContext: nextContext,
      messages: nextMessages,
      history: historyState.history,
      historyIndex: historyState.historyIndex,
      replaySourceHistory: undefined,
      replaySourceSessionId: undefined,
      isBusy: false,
      error: undefined,
    });
  },
  openDownwardArrow: () => {
    const { sessionContext, messages, summaryMarkdown, history, historyIndex } = get();
    const nextContext: SessionContext = {
      ...sessionContext,
      meta: {
        ...sessionContext.meta,
        stage: "DA_THOUGHT_PICK",
        completedStages: [],
      },
    };
    const nextMessages: ChatMessage[] = [
      ...messages,
      createMessage("bot", "Давайте исследуем корень вашей мысли методом «Стрелка вниз». Какую автоматическую мысль вы хотите исследовать?", "DA_THOUGHT_PICK"),
    ];
    const historyState = pushSnapshot(
      history,
      historyIndex,
      createSnapshot(nextContext, nextMessages, summaryMarkdown),
    );

    set({
      currentWorkflowStep: "downward-arrow",
      sessionContext: nextContext,
      messages: nextMessages,
      history: historyState.history,
      historyIndex: historyState.historyIndex,
      replaySourceHistory: undefined,
      replaySourceSessionId: undefined,
      isBusy: false,
      error: undefined,
    });
  },
  openConsolidation: () => {
    const { sessionContext, messages, summaryMarkdown, history, historyIndex } = get();
    const nextContext: SessionContext = {
      ...sessionContext,
      meta: {
        ...sessionContext.meta,
        stage: "CS_SKILLS",
        completedStages: [],
      },
    };
    const nextMessages: ChatMessage[] = [
      ...messages,
      createMessage("bot", "Давайте подведём итоги. Какие навыки или техники вы освоили за время работы?", "CS_SKILLS"),
    ];
    const historyState = pushSnapshot(
      history,
      historyIndex,
      createSnapshot(nextContext, nextMessages, summaryMarkdown),
    );

    set({
      currentWorkflowStep: "consolidation",
      sessionContext: nextContext,
      messages: nextMessages,
      history: historyState.history,
      historyIndex: historyState.historyIndex,
      replaySourceHistory: undefined,
      replaySourceSessionId: undefined,
      isBusy: false,
      error: undefined,
    });
  },
  resetSession: () => {
    const { uiLanguage, provider } = get();
    const { nextContext, nextMessages } = buildThoughtRecordStart(uiLanguage);

    set({
      provider,
      uiLanguage,
      sessionId: createSessionId(),
      currentWorkflowStep: "thought-record",
      sessionContext: nextContext,
      messages: nextMessages,
      summaryMarkdown: "",
      saveVersion: 0,
      history: [createSnapshot(nextContext, nextMessages, "")],
      historyIndex: 0,
      replaySourceHistory: undefined,
      replaySourceSessionId: undefined,
      isBusy: false,
      error: undefined,
    });
  },
  restoreSession: (session) => {
    const { restoredHistory, restoredIndex, currentSnapshot } = resolveRestoredSession(session);
    const syncedContext = syncCaseV3FromSessionContext(currentSnapshot.sessionContext);
    const inferredWorkflowStep = inferResumeWorkflowStep(syncedContext);
    const restoredWorkflowStep =
      session.currentWorkflowStep && session.currentWorkflowStep === inferredWorkflowStep
        ? session.currentWorkflowStep
        : inferredWorkflowStep;

    set((state) => ({
      provider: state.provider,
      uiLanguage: state.uiLanguage,
      sessionId: session.sessionId,
      currentWorkflowStep: restoredWorkflowStep,
      sessionContext: cloneSnapshotValue(syncedContext),
      messages: cloneSnapshotValue(currentSnapshot.messages),
      summaryMarkdown: currentSnapshot.summaryMarkdown,
      saveVersion: 0,
      history: restoredHistory.map((item) => ({
        ...item,
        sessionContext: cloneSnapshotValue(item.sessionContext),
        messages: cloneSnapshotValue(item.messages),
      })),
      historyIndex: restoredIndex,
      replaySourceHistory: restoredHistory.map((item) => ({
        ...item,
        sessionContext: cloneSnapshotValue(item.sessionContext),
        messages: cloneSnapshotValue(item.messages),
      })),
      replaySourceSessionId: session.sessionId,
      isBusy: false,
      error: undefined,
    }));
  },
  goToPreviousSnapshot: () =>
    set((state) => {
      if (state.historyIndex <= 0) {
        return {};
      }

      const snapshot = state.history[state.historyIndex - 1];
      return {
        currentWorkflowStep: inferWorkflowStep(snapshot.sessionContext),
        sessionContext: cloneSnapshotValue(snapshot.sessionContext),
        messages: cloneSnapshotValue(snapshot.messages),
        summaryMarkdown: snapshot.summaryMarkdown,
        historyIndex: state.historyIndex - 1,
        isBusy: false,
        error: undefined,
      };
    }),
  goToNextSnapshot: () =>
    set((state) => {
      if (state.historyIndex >= state.history.length - 1) {
        return {};
      }

      const snapshot = state.history[state.historyIndex + 1];
      return {
        currentWorkflowStep: inferWorkflowStep(snapshot.sessionContext),
        sessionContext: cloneSnapshotValue(snapshot.sessionContext),
        messages: cloneSnapshotValue(snapshot.messages),
        summaryMarkdown: snapshot.summaryMarkdown,
        historyIndex: state.historyIndex + 1,
        isBusy: false,
        error: undefined,
      };
    }),
  goToSnapshot: (index) =>
    set((state) => {
      if (index < 0 || index >= state.history.length || index === state.historyIndex) {
        return {};
      }

      const snapshot = state.history[index];
      return {
        currentWorkflowStep: inferWorkflowStep(snapshot.sessionContext),
        sessionContext: cloneSnapshotValue(snapshot.sessionContext),
        messages: cloneSnapshotValue(snapshot.messages),
        summaryMarkdown: snapshot.summaryMarkdown,
        historyIndex: index,
        isBusy: false,
        error: undefined,
      };
    }),
  reprocessNextStep: () =>
    set((state) => {
      const sourceHistory =
        state.replaySourceHistory?.length
          ? state.replaySourceHistory
          : state.history.map((item) =>
              createSnapshot(item.sessionContext, item.messages, item.summaryMarkdown),
            );

      if (state.historyIndex >= sourceHistory.length - 1) {
        return {};
      }

      const currentSnapshot = state.history[state.historyIndex];
      const sourceCurrentSnapshot = sourceHistory[state.historyIndex];
      const sourceSnapshot = sourceHistory[state.historyIndex + 1];
      const replayUserMessage = findReplayUserMessage(
        sourceCurrentSnapshot.messages,
        sourceSnapshot.messages,
      );

      if (!replayUserMessage) {
        return {
          error:
            state.uiLanguage === "en"
              ? "No saved user message was found for the next step."
              : "Для следующего шага не найден сохраненный ответ пользователя.",
        };
      }

      const workflowStep = inferWorkflowStep(currentSnapshot.sessionContext);
      const dialogueId = getDialogueIdForStep(workflowStep);
      const rebuilt = runLocalDialogueTurn(
        dialogueId,
        cloneSnapshotValue(currentSnapshot.sessionContext),
        cloneSnapshotValue(currentSnapshot.messages),
        replayUserMessage,
        state.uiLanguage,
      );
      const rebuiltSummary = buildTherapistSummary(
        repairSessionContextForSummary(rebuilt.sessionContext),
        state.uiLanguage,
      );
      const nextHistory = state.history.slice(0, state.historyIndex + 1);
      nextHistory.push(
        createSnapshot(rebuilt.sessionContext, rebuilt.messages, rebuiltSummary),
      );
      const shouldForkSession =
        !state.replaySourceSessionId || state.sessionId === state.replaySourceSessionId;

      return {
        sessionId: shouldForkSession ? createSessionId() : state.sessionId,
        currentWorkflowStep: inferWorkflowStep(rebuilt.sessionContext),
        sessionContext: rebuilt.sessionContext,
        messages: rebuilt.messages,
        summaryMarkdown: rebuiltSummary,
        history: nextHistory,
        historyIndex: nextHistory.length - 1,
        replaySourceHistory: sourceHistory,
        replaySourceSessionId: state.replaySourceSessionId ?? state.sessionId,
        saveVersion: state.saveVersion + 1,
        isBusy: false,
        error: undefined,
      };
    }),
}));


