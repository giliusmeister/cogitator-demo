import type { AppAiProvider } from "../ai/models";
import type {
  ChatMessage,
  DialogueDecision,
  SessionContext,
} from "../cbt/sessionContext";
import type { UiLanguage } from "../i18n/ui";

export type RiskAnswer = "yes" | "no" | "unknown" | "unclear";

export interface BaseRiskState {
  suicidalThoughts: RiskAnswer;
  selfHarm: RiskAnswer;
  dangerToOthers: RiskAnswer;
  alcoholOrDrugs: RiskAnswer;
  medication: RiskAnswer;
  crisisNotes?: string;
}

export interface BaseDialogueMeta {
  dialogueId: string;
  dialogueVersion: number;
  stage: string;
  completedStages: string[];
  messageCount: number;
  estimatedInputTokens: number;
  estimatedOutputTokens: number;
}

export interface BaseSessionContext {
  clientName?: string;
  risks: BaseRiskState;
  unclearPoints: string[];
  meta: BaseDialogueMeta;
}

export interface DialogueState<TContext> {
  base: BaseSessionContext;
  context: TContext;
}

export interface StageTextParams<TContext> {
  language: UiLanguage;
  state: DialogueState<TContext>;
  missingFields: string[];
}

export interface DialogueStageDefinition<TContext> {
  id: string;
  label: Record<UiLanguage, string>;
  question:
    | Record<UiLanguage, string>
    | ((params: StageTextParams<TContext>) => string);
  kind?: "normal" | "risk" | "summary" | "system";
  isSkippable?: boolean;
}

export interface ExtractLocalParams<TContext> {
  state: DialogueState<TContext>;
  message: string;
  previousBotMessage?: string;
  language: UiLanguage;
}

export interface MergeContextParams<TContext> {
  current: TContext;
  localPatched: TContext;
  aiPatched: TContext;
  message: string;
  stage: string;
}

export interface MissingFieldsParams<TContext> {
  state: DialogueState<TContext>;
  stageId: string;
}

export interface BuildQuestionParams<TContext> {
  state: DialogueState<TContext>;
  stageId: string;
  missingFields: string[];
  language: UiLanguage;
}

export interface BuildBridgeParams<TContext> {
  state: DialogueState<TContext>;
  fromStageId: string;
  toStageId: string;
  language: UiLanguage;
}

export interface BuildSummaryParams<TContext> {
  state: DialogueState<TContext>;
  language: UiLanguage;
}

export interface PromptParams<TContext> {
  state: DialogueState<TContext>;
  language: UiLanguage;
  messages: ChatMessage[];
  latestUserMessage?: string;
}

export interface DialogueAiAdapters<TContext> {
  buildExtractorPrompt(params: PromptParams<TContext>): string;
  buildDialoguePrompt(params: PromptParams<TContext>): string;
  buildSummaryPrompt(params: PromptParams<TContext>): string;
  normalizeAiPatch?(patch: unknown): Partial<TContext>;
}

export interface DialogueDefinition<TContext> {
  id: string;
  version: number;
  title: string;
  stages: DialogueStageDefinition<TContext>[];
  orderedStages: string[];
  createInitialContext(): TContext;
  createInitialBaseContext(): Omit<BaseSessionContext, "meta">;
  extractLocal(params: ExtractLocalParams<TContext>): Partial<TContext>;
  mergeContext(params: MergeContextParams<TContext>): TContext;
  getMissingFields(params: MissingFieldsParams<TContext>): string[];
  buildQuestion(params: BuildQuestionParams<TContext>): string;
  buildBridge?(params: BuildBridgeParams<TContext>): string | undefined;
  buildSummary(params: BuildSummaryParams<TContext>): string;
  repairForSummary?(context: TContext): TContext;
  // Protocol hooks — replace hardcoded if/else in store
  isReady?(sessionContext: SessionContext): boolean;
  placeholderMessage?(language: UiLanguage): string;
  pruneClarificationNotes?(sessionContext: SessionContext): SessionContext;
  postProcessContext?(sessionContext: SessionContext): SessionContext;
  createInitialLegacySessionContext?(): SessionContext;
  extractLegacySessionPatch?(params: {
    sessionContext: SessionContext;
    message: string;
    previousBotMessage?: string;
    language: UiLanguage;
  }): Partial<SessionContext>;
  mergeLegacySessionContext?(params: {
    current: SessionContext;
    localPatched: SessionContext;
    aiPatched: SessionContext;
    message: string;
    stage: string;
  }): SessionContext;
  getLegacyMissingFields?(sessionContext: SessionContext, stageId: string): string[];
  buildLegacyQuestion?(
    sessionContext: SessionContext,
    stageId: string,
    missingFields: string[],
    language: UiLanguage,
  ): string;
  buildLegacyBridge?(
    fromStageId: string,
    toStageId: string,
    language: UiLanguage,
  ): string | undefined;
  decideLegacyNextStep?(
    sessionContext: SessionContext,
    language: UiLanguage,
  ): DialogueDecision;
  ai?: DialogueAiAdapters<TContext>;
}

export interface RuntimeInput<TContext> {
  definition: DialogueDefinition<TContext>;
  provider: AppAiProvider;
  language: UiLanguage;
  state: DialogueState<TContext>;
  messages: ChatMessage[];
  userMessage: string;
  previousBotMessage?: string;
}

export interface RuntimeOutput<TContext> {
  state: DialogueState<TContext>;
  messages: ChatMessage[];
  error?: string;
}
