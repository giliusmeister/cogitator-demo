import type { DialogueDecision, SessionContext } from "../../cbt/sessionContext";
import { orderedBeliefWorkStages, type SessionStage } from "../../cbt/stages";
import type { UiLanguage } from "../../i18n/ui";
import { getBeliefWorkMissingFields } from "./missingFields";
import { buildBeliefWorkBridge, buildBeliefWorkQuestion } from "./questions";

function findNextRelevantStage(
  sessionContext: SessionContext,
  currentStage: SessionStage,
) {
  const currentIndex = orderedBeliefWorkStages.indexOf(currentStage);

  for (let index = currentIndex + 1; index < orderedBeliefWorkStages.length; index += 1) {
    const candidateStage = orderedBeliefWorkStages[index];
    const missingFields = getBeliefWorkMissingFields(sessionContext, candidateStage);

    if (missingFields.length > 0) {
      return { nextStage: candidateStage, missingFields };
    }
  }

  return { nextStage: "END" as SessionStage, missingFields: [] };
}

export function decideBeliefWorkNextStep(
  sessionContext: SessionContext,
  language: UiLanguage,
): DialogueDecision {
  const currentStage = sessionContext.meta.stage;
  const missingFields = getBeliefWorkMissingFields(sessionContext, currentStage);

  if (missingFields.length > 0) {
    return {
      nextStage: currentStage,
      missingFields,
      shouldAskClarifyingQuestion: true,
      suggestedQuestion: buildBeliefWorkQuestion(sessionContext, currentStage, language),
      shouldMakeMicroSummary: false,
    };
  }

  const { nextStage, missingFields: nextMissingFields } = findNextRelevantStage(sessionContext, currentStage);

  return {
    nextStage,
    missingFields: nextMissingFields,
    shouldAskClarifyingQuestion: nextStage !== "END",
    suggestedQuestion: buildBeliefWorkQuestion(sessionContext, nextStage, language),
    shouldMakeMicroSummary: false,
  };
}

export function buildBeliefWorkStageBridge(
  currentStage: SessionStage,
  nextStage: SessionStage,
  language: UiLanguage,
) {
  return buildBeliefWorkBridge(currentStage, nextStage, language);
}
