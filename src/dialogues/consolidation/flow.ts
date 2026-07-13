import type { SessionStage } from "../../cbt/stages";
import type { DialogueDecision } from "../../cbt/sessionContext";
import type { SessionContext } from "../../cbt/sessionContext";
import type { UiLanguage } from "../../i18n/ui";
import { orderedConsolidationStages } from "../../cbt/stages";
import { getConsolidationMissingFields } from "./missingFields";

function decision(nextStage: SessionStage, missingFields: string[] = []): DialogueDecision {
  return { nextStage, suggestedQuestion: "", missingFields, shouldAskClarifyingQuestion: false, shouldMakeMicroSummary: false };
}

export function decideConsolidationNextStep(
  sessionContext: SessionContext,
  _language: UiLanguage,
): DialogueDecision {
  const currentStage = sessionContext.meta.stage as SessionStage;
  const currentIndex = orderedConsolidationStages.indexOf(currentStage);

  if (currentIndex < 0) {
    return decision(orderedConsolidationStages[0]);
  }

  for (let index = currentIndex + 1; index < orderedConsolidationStages.length; index++) {
    const candidateStage = orderedConsolidationStages[index];
    if (candidateStage === "END") {
      return decision("END");
    }
    const missingFields = getConsolidationMissingFields(sessionContext, candidateStage);
    if (missingFields.length > 0) {
      return decision(candidateStage as SessionStage, missingFields);
    }
  }

  return decision("END");
}
