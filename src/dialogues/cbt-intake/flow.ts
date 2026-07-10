import { getProblemFromCase } from "../../cbt/caseModelV3Runtime";
import type { DialogueDecision, SessionContext } from "../../cbt/sessionContext";
import { orderedThoughtRecordStages, type SessionStage } from "../../cbt/stages";
import type { UiLanguage } from "../../i18n/ui";
import { getCbtMissingFields } from "./missingFields";
import {
  buildCbtQuestionForStage,
  buildCbtStageBridge,
  cbtStageQuestionsByLanguage,
} from "./questions";

function findNextRelevantStage(
  sessionContext: SessionContext,
  currentStage: SessionStage,
): {
  nextStage: SessionStage;
  missingFields: string[];
  completionMessageStage?: SessionStage;
} {
  const currentIndex = orderedThoughtRecordStages.indexOf(currentStage);

  for (let index = currentIndex + 1; index < orderedThoughtRecordStages.length; index += 1) {
    const candidateStage = orderedThoughtRecordStages[index];
    const missingFields = getCbtMissingFields(sessionContext, candidateStage);

    if (missingFields.length > 0) {
      return {
        nextStage: candidateStage,
        missingFields,
      };
    }
  }

  return {
    nextStage: "END",
    missingFields: [],
    completionMessageStage: "SUMMARY_FOR_THERAPIST",
  };
}

export function decideCbtNextStep(
  sessionContext: SessionContext,
  language: UiLanguage,
): DialogueDecision {
  const currentStage = sessionContext.meta.stage;
  const problem = getProblemFromCase(sessionContext);
  const missingFields = getCbtMissingFields(sessionContext, currentStage);

  if (missingFields.length > 0) {
    return {
      nextStage: currentStage,
      missingFields,
      shouldAskClarifyingQuestion: true,
      suggestedQuestion: buildCbtQuestionForStage(
        sessionContext,
        currentStage,
        missingFields,
        language,
      ),
      shouldMakeMicroSummary: false,
    };
  }

  const { nextStage, missingFields: nextStageMissingFields, completionMessageStage } = findNextRelevantStage(
    sessionContext,
    currentStage,
  );
  const stageQuestions = cbtStageQuestionsByLanguage[language];
  const completionMessage =
    completionMessageStage
      ? stageQuestions[completionMessageStage]
      : undefined;

  return {
    nextStage,
    missingFields: nextStageMissingFields,
    shouldAskClarifyingQuestion: true,
    suggestedQuestion:
      completionMessage
        ? completionMessage
        : nextStageMissingFields.length > 0
        ? buildCbtQuestionForStage(
            sessionContext,
            nextStage,
            nextStageMissingFields,
            language,
          )
        : stageQuestions[nextStage] ??
          (language === "en"
            ? "Could you tell me a little more about that?"
            : "Рассскажите об этом чуть подробнее."),
    shouldMakeMicroSummary: currentStage === "MAIN_COMPLAINT",
    microSummary:
      currentStage === "MAIN_COMPLAINT" && problem.text
        ? language === "en"
          ? `Thank you. I understand the main concern as: ${problem.text}`
          : `Спасибо. Я понял основной запрос так: ${problem.text}`
        : undefined,
  };
}

export function buildCbtBridge(
  currentStage: SessionStage,
  nextStage: SessionStage,
  language: UiLanguage,
): string | undefined {
  return buildCbtStageBridge(currentStage, nextStage, language);
}
