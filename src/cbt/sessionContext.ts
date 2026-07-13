import type { AiTransportMode, AppAiProvider } from "../ai/models";
import type { SessionStage } from "./stages";
import type { SlotState } from "./slotModel";
import { createEmptySlotState } from "./slotModel";
import type { UiLanguage } from "../i18n/ui";
import { createEmptyCbtCaseV3, type CbtCaseV3 } from "./caseModelV3";
import type { ThoughtKind } from "../normalizer/classifiers/thoughtClassifier";

export interface CbtEmotion {
  name: string;
  intensity0to100?: number;
}

export type IntakeRawStatementKind = ThoughtKind;

export interface SessionContext {
  schemaVersion?: 3;
  clientName?: string;
  currentState: {
    score0to100?: number;
    mainEmotions: string[];
    weekSummary?: string;
    positiveChanges?: string;
    worseningFactors?: string;
  };
  risks: {
    suicidalThoughts: RiskAnswer;
    selfHarm: RiskAnswer;
    dangerToOthers: RiskAnswer;
    alcoholOrDrugs: RiskAnswer;
    medication: RiskAnswer;
    crisisNotes?: string;
  };
  expectations: {
    fromTherapist?: string;
    fromTherapy?: string;
    doubts?: string;
    previousTherapyExperience?: string;
  };
  agendaItems: string[];
  caseDataV3: CbtCaseV3;
  runtime: {
    intake: {
      thoughtInquiryCount: number;
      thoughtStatus: "unknown" | "reported" | "deferred";
      emotionClarificationNeeded?: boolean;
      rawStatements: Array<{
        text: string;
        kind: IntakeRawStatementKind;
      }>;
      slotState: SlotState;
    };
    cognitiveEvaluation: {
      selectedThoughtId?: string;
      completedThoughtIds: string[];
    };
    beliefWork: {
      selectedThoughtId?: string;
      selectedBeliefId?: string;
      downwardArrowAttemptCount?: number;
      beliefTypeConfirmed?: boolean;
      beliefTextAttemptCount?: number;
      beliefTypeAttemptCount?: number;
      beliefConfidenceBeforeAttemptCount?: number;
      beliefConfidenceAfterAttemptCount?: number;
      beliefEvidenceForAttemptCount?: number;
      beliefEvidenceAgainstAttemptCount?: number;
      beliefAlternativesAttemptCount?: number;
      beliefAdvantagesAttemptCount?: number;
      beliefDisadvantagesAttemptCount?: number;
      completedBeliefIds: string[];
    };
    // Generic protocol runtime — tracks active protocol state for any protocol
    protocolRuntime?: {
      activeProtocol: string;
      activeEntityId?: string;
      pendingSlot?: string;
      attemptsBySlot: Record<string, number>;
      lastPromptStrategy?: string;
      slotValues: Record<string, unknown>;
    };
  };
  unclearPoints: string[];
  meta: {
    stage: SessionStage;
    completedStages: SessionStage[];
    messageCount: number;
    estimatedInputTokens: number;
    estimatedOutputTokens: number;
  };
}

export interface ChatMessage {
  id: string;
  role: "user" | "bot" | "system";
  text: string;
  stage: SessionStage;
  createdAt: string;
}

export interface ExtractionResult {
  patch: Partial<SessionContext>;
  detectedRisks: string[];
  confidence: number;
  notes: string[];
}

export interface DialogueDecision {
  nextStage: SessionStage;
  missingFields: string[];
  shouldAskClarifyingQuestion: boolean;
  suggestedQuestion: string;
  shouldMakeMicroSummary: boolean;
  microSummary?: string;
}

export type RiskAnswer = "yes" | "no" | "unclear" | "unknown";

export interface TherapistSummaryInput {
  provider: AppAiProvider;
  aiTransport?: AiTransportMode;
  uiLanguage: UiLanguage;
  sessionContext: SessionContext;
  messages: ChatMessage[];
  latestUserMessage?: string;
}

export function createInitialSessionContext(): SessionContext {
  return {
    schemaVersion: 3,
    currentState: {
      mainEmotions: [],
    },
    risks: {
      suicidalThoughts: "unknown",
      selfHarm: "unknown",
      dangerToOthers: "unknown",
      alcoholOrDrugs: "unknown",
      medication: "unknown",
    },
    expectations: {},
    agendaItems: [],
    caseDataV3: createEmptyCbtCaseV3(),
    runtime: {
      intake: {
        thoughtInquiryCount: 0,
        thoughtStatus: "unknown",
        emotionClarificationNeeded: false,
        rawStatements: [],
        slotState: createEmptySlotState(),
      },
      cognitiveEvaluation: {
        completedThoughtIds: [],
      },
      beliefWork: {
        downwardArrowAttemptCount: 0,
        beliefTypeConfirmed: false,
        beliefTextAttemptCount: 0,
        beliefTypeAttemptCount: 0,
        beliefConfidenceBeforeAttemptCount: 0,
        beliefConfidenceAfterAttemptCount: 0,
        beliefEvidenceForAttemptCount: 0,
        beliefEvidenceAgainstAttemptCount: 0,
        beliefAlternativesAttemptCount: 0,
        beliefAdvantagesAttemptCount: 0,
        beliefDisadvantagesAttemptCount: 0,
        completedBeliefIds: [],
      },
    },
    unclearPoints: [],
    meta: {
      stage: "START",
      completedStages: [],
      messageCount: 0,
      estimatedInputTokens: 0,
      estimatedOutputTokens: 0,
    },
  };
}
