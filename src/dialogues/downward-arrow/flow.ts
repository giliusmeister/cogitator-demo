import type { SessionStage } from "../../cbt/stages";
import type { DialogueDecision } from "../../cbt/sessionContext";
import type { SessionContext } from "../../cbt/sessionContext";
import type { UiLanguage } from "../../i18n/ui";
import { orderedDownwardArrowStages } from "../../cbt/stages";
import { getDownwardArrowMissingFields } from "./missingFields";

function decision(nextStage: SessionStage, missingFields: string[] = []): DialogueDecision {
  return { nextStage, suggestedQuestion: "", missingFields, shouldAskClarifyingQuestion: false, shouldMakeMicroSummary: false };
}

export function decideDownwardArrowNextStep(
  sessionContext: SessionContext,
  _language: UiLanguage,
): DialogueDecision {
  const currentStage = sessionContext.meta.stage as SessionStage;
  const currentIndex = orderedDownwardArrowStages.indexOf(currentStage);

  if (currentIndex < 0) {
    return decision(orderedDownwardArrowStages[0]);
  }

  for (let index = currentIndex + 1; index < orderedDownwardArrowStages.length; index++) {
    const candidateStage = orderedDownwardArrowStages[index];
    if (candidateStage === "END") {
      return decision("END");
    }
    const missingFields = getDownwardArrowMissingFields(sessionContext, candidateStage);
    if (missingFields.length > 0) {
      return decision(candidateStage as SessionStage, missingFields);
    }
  }

  return decision("END");
}
