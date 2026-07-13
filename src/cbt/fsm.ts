import { getCbtMissingFields as getMissingFields } from "../dialogues/cbt-intake/missingFields";
import { getProblemFromCase } from "./caseModelV3Runtime";
import type { DialogueDecision, SessionContext } from "./sessionContext";
import { orderedStages, type SessionStage } from "./stages";
import type { UiLanguage } from "../i18n/ui";
import {
  buildCbtQuestionForStage,
  buildCbtStageBridge,
  cbtStageQuestionsByLanguage,
} from "../dialogues/cbt-intake/questions";

function findNextRelevantStage(
  sessionContext: SessionContext,
  currentStage: SessionStage,
): {
  nextStage: SessionStage;
  missingFields: string[];
} {
  const currentIndex = orderedStages.indexOf(currentStage);

  for (let index = currentIndex + 1; index < orderedStages.length; index += 1) {
    const candidateStage = orderedStages[index];
    const missingFields = getMissingFields(sessionContext, candidateStage);

    if (missingFields.length > 0) {
      return {
        nextStage: candidateStage,
        missingFields,
      };
    }
  }

  return {
    nextStage: currentStage === "END" ? "END" : "SUMMARY_FOR_THERAPIST",
    missingFields: getMissingFields(sessionContext, "SUMMARY_FOR_THERAPIST"),
  };
}

export function buildStageBridge(
  currentStage: SessionStage,
  nextStage: SessionStage,
  language: UiLanguage,
): string | undefined {
  return buildCbtStageBridge(currentStage, nextStage, language);
}

export function decideNextStep(
  sessionContext: SessionContext,
  language: UiLanguage,
): DialogueDecision {
  const currentStage = sessionContext.meta.stage;
  const problem = getProblemFromCase(sessionContext);
  const missingFields = getMissingFields(sessionContext, currentStage);

  if (missingFields.length > 0) {
    return {
      nextStage: currentStage,
      missingFields,
      shouldAskClarifyingQuestion: true,
      suggestedQuestion: buildQuestionForStage(sessionContext, currentStage, missingFields, language),
      shouldMakeMicroSummary: false,
    };
  }

  const { nextStage, missingFields: nextStageMissingFields } = findNextRelevantStage(
    sessionContext,
    currentStage,
  );
  const stageQuestions = cbtStageQuestionsByLanguage[language];

  return {
    nextStage,
    missingFields: nextStageMissingFields,
    shouldAskClarifyingQuestion: true,
    suggestedQuestion:
      nextStageMissingFields.length > 0
        ? buildQuestionForStage(sessionContext, nextStage, nextStageMissingFields, language)
        : stageQuestions[nextStage] ??
          (language === "en"
            ? "Could you tell me a little more about that?"
            : "Расскажите об этом чуть подробнее."),
    shouldMakeMicroSummary: currentStage === "MAIN_COMPLAINT",
    microSummary:
      currentStage === "MAIN_COMPLAINT" && problem.text
        ? language === "en"
          ? `Thank you. I understand the main concern as: ${problem.text}`
          : `Спасибо. Я понял основной запрос так: ${problem.text}`
        : undefined,
  };
}

export function buildQuestionForStage(
  sessionContext: SessionContext,
  stage: SessionStage,
  missingFields: string[],
  language: UiLanguage,
): string {
  return buildCbtQuestionForStage(sessionContext, stage, missingFields, language);
}
