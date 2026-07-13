import type { SessionStage } from "../../cbt/stages";
import type { DialogueDecision } from "../../cbt/sessionContext";
import type { SessionContext } from "../../cbt/sessionContext";
import type { UiLanguage } from "../../i18n/ui";
import { orderedBehavioralExperimentStages } from "../../cbt/stages";
import { getBehavioralExperimentMissingFields } from "./missingFields";

function decision(nextStage: SessionStage, missingFields: string[] = []): DialogueDecision {
  return { nextStage, suggestedQuestion: "", missingFields, shouldAskClarifyingQuestion: false, shouldMakeMicroSummary: false };
}

export function decideBehavioralExperimentNextStep(
  sessionContext: SessionContext,
  _language: UiLanguage,
): DialogueDecision {
  const currentStage = sessionContext.meta.stage as SessionStage;
  const currentIndex = orderedBehavioralExperimentStages.indexOf(currentStage);

  if (currentIndex < 0) {
    return decision(orderedBehavioralExperimentStages[0]);
  }

  for (let index = currentIndex + 1; index < orderedBehavioralExperimentStages.length; index++) {
    const candidateStage = orderedBehavioralExperimentStages[index];
    if (candidateStage === "END") {
      return decision("END");
    }
    const missingFields = getBehavioralExperimentMissingFields(sessionContext, candidateStage);
    if (missingFields.length > 0) {
      return decision(candidateStage as SessionStage, missingFields);
    }
  }

  return decision("END");
}
