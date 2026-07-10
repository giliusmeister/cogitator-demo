import type { DialogueDefinition } from "./types";
import type { DialogueDecision, SessionContext } from "../cbt/sessionContext";
import type { UiLanguage } from "../i18n/ui";
import type { DialogueId, DialogueContextMap } from "../dialogues";
import { getDialogueDefinition } from "../dialogues";

function getLegacyCapableDefinition<TDialogueId extends DialogueId>(dialogueId: TDialogueId) {
  const definition = getDialogueDefinition(dialogueId) as unknown as DialogueDefinition<DialogueContextMap[TDialogueId]>;

  if (!definition.createInitialLegacySessionContext) {
    throw new Error(`Dialogue ${dialogueId} does not provide createInitialLegacySessionContext()`);
  }

  if (!definition.extractLegacySessionPatch) {
    throw new Error(`Dialogue ${dialogueId} does not provide extractLegacySessionPatch()`);
  }

  if (!definition.mergeLegacySessionContext) {
    throw new Error(`Dialogue ${dialogueId} does not provide mergeLegacySessionContext()`);
  }

  if (!definition.getLegacyMissingFields) {
    throw new Error(`Dialogue ${dialogueId} does not provide getLegacyMissingFields()`);
  }

  if (!definition.buildLegacyQuestion) {
    throw new Error(`Dialogue ${dialogueId} does not provide buildLegacyQuestion()`);
  }

  if (!definition.decideLegacyNextStep) {
    throw new Error(`Dialogue ${dialogueId} does not provide decideLegacyNextStep()`);
  }

  return definition;
}

export function createInitialLegacySessionContext(dialogueId: DialogueId): SessionContext {
  return getLegacyCapableDefinition(dialogueId).createInitialLegacySessionContext!();
}

export function extractLegacySessionPatch(
  dialogueId: DialogueId,
  sessionContext: SessionContext,
  message: string,
  previousBotMessage: string | undefined,
  language: UiLanguage,
): Partial<SessionContext> {
  return getLegacyCapableDefinition(dialogueId).extractLegacySessionPatch!({
    sessionContext,
    message,
    previousBotMessage,
    language,
  });
}

export function mergeLegacySessionContext(
  dialogueId: DialogueId,
  current: SessionContext,
  localPatched: SessionContext,
  aiPatched: SessionContext,
  message: string,
  stage: string,
): SessionContext {
  return getLegacyCapableDefinition(dialogueId).mergeLegacySessionContext!({
    current,
    localPatched,
    aiPatched,
    message,
    stage,
  });
}

export function getLegacyMissingFields(
  dialogueId: DialogueId,
  sessionContext: SessionContext,
  stageId: string,
): string[] {
  return getLegacyCapableDefinition(dialogueId).getLegacyMissingFields!(sessionContext, stageId);
}

export function buildLegacyQuestion(
  dialogueId: DialogueId,
  sessionContext: SessionContext,
  stageId: string,
  missingFields: string[],
  language: UiLanguage,
): string {
  return getLegacyCapableDefinition(dialogueId).buildLegacyQuestion!(
    sessionContext,
    stageId,
    missingFields,
    language,
  );
}

export function buildLegacyBridge(
  dialogueId: DialogueId,
  fromStageId: string,
  toStageId: string,
  language: UiLanguage,
): string | undefined {
  const definition = getLegacyCapableDefinition(dialogueId);
  return definition.buildLegacyBridge?.(fromStageId, toStageId, language);
}

export function decideLegacyNextStep(
  dialogueId: DialogueId,
  sessionContext: SessionContext,
  language: UiLanguage,
): DialogueDecision {
  return getLegacyCapableDefinition(dialogueId).decideLegacyNextStep!(sessionContext, language);
}

