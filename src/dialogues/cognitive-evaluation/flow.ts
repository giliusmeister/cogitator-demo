import type { DialogueDecision, SessionContext } from "../../cbt/sessionContext";
import { orderedCognitiveEvaluationStages, type SessionStage } from "../../cbt/stages";
import type { UiLanguage } from "../../i18n/ui";
import { getCognitiveEvaluationMissingFields } from "./missingFields";
import {
  buildCognitiveEvaluationBridge,
  buildCognitiveEvaluationQuestion,
} from "./questions";
import {
  buildNextThoughtCycleContext,
  getCognitiveEvaluationThoughtRefs,
  getEffectiveSelectedThoughtText,
  hasMoreThoughtsToEvaluate,
} from "./runtime";

function buildCompletedThoughtsMessage(
  sessionContext: SessionContext,
  language: UiLanguage,
) {
  const thoughtCount = getCognitiveEvaluationThoughtRefs(sessionContext).length;

  if (language === "en") {
    return thoughtCount > 1
      ? `Evaluation of all ${thoughtCount} thoughts is complete.`
      : "Thought evaluation is complete.";
  }

  return thoughtCount > 1
    ? `Разбор всех ${thoughtCount} мыслей завершён.`
    : "Разбор мысли завершён.";
}

function findNextRelevantStage(
  sessionContext: SessionContext,
  currentStage: SessionStage,
) {
  const currentIndex = orderedCognitiveEvaluationStages.indexOf(currentStage);

  for (let index = currentIndex + 1; index < orderedCognitiveEvaluationStages.length; index += 1) {
    const candidateStage = orderedCognitiveEvaluationStages[index];
    const missingFields = getCognitiveEvaluationMissingFields(sessionContext, candidateStage);

    if (missingFields.length > 0) {
      return { nextStage: candidateStage, missingFields };
    }
  }

  return { nextStage: "END" as SessionStage, missingFields: [] };
}

export function decideCognitiveEvaluationNextStep(
  sessionContext: SessionContext,
  language: UiLanguage,
): DialogueDecision {
  const currentStage = sessionContext.meta.stage;
  const missingFields = getCognitiveEvaluationMissingFields(sessionContext, currentStage);

  if (missingFields.length > 0) {
    return {
      nextStage: currentStage,
      missingFields,
      shouldAskClarifyingQuestion: true,
      suggestedQuestion: buildCognitiveEvaluationQuestion(sessionContext, currentStage, language),
      shouldMakeMicroSummary: false,
    };
  }

  const { nextStage, missingFields: nextMissingFields } = findNextRelevantStage(sessionContext, currentStage);
  const selectedThought = getEffectiveSelectedThoughtText(sessionContext);
  const shouldContinueWithNextThought =
    currentStage === "EMOTION_RECHECK" &&
    nextStage === "END" &&
    hasMoreThoughtsToEvaluate(sessionContext);
  const nextThoughtContext = shouldContinueWithNextThought
    ? buildNextThoughtCycleContext(sessionContext)
    : undefined;
  const nextThoughtText = nextThoughtContext ? getEffectiveSelectedThoughtText(nextThoughtContext) : undefined;

  return {
    nextStage: shouldContinueWithNextThought ? "BELIEF_BEFORE" : nextStage,
    missingFields: shouldContinueWithNextThought ? [] : nextMissingFields,
    shouldAskClarifyingQuestion: shouldContinueWithNextThought || nextStage !== "END",
    suggestedQuestion:
      shouldContinueWithNextThought && nextThoughtContext
        ? buildCognitiveEvaluationQuestion(nextThoughtContext, "BELIEF_BEFORE", language)
        : nextStage === "END"
        ? buildCompletedThoughtsMessage(sessionContext, language)
        : buildCognitiveEvaluationQuestion(sessionContext, nextStage, language),
    shouldMakeMicroSummary:
      (currentStage === "THOUGHT_PICK" && Boolean(selectedThought)) ||
      shouldContinueWithNextThought,
    microSummary:
      currentStage === "THOUGHT_PICK" && selectedThought
        ? language === "en"
          ? `We'll evaluate this thought: ${selectedThought}`
          : `Будем оценивать такую мысль: ${selectedThought}`
        : shouldContinueWithNextThought && nextThoughtText
          ? language === "en"
            ? `We've finished with that thought. Next, let's evaluate: ${nextThoughtText}`
            : `С этой мыслью закончили. Теперь перейдем к мысли: ${nextThoughtText}`
        : undefined,
  };
}

export function buildCognitiveEvaluationStageBridge(
  currentStage: SessionStage,
  nextStage: SessionStage,
  language: UiLanguage,
) {
  return buildCognitiveEvaluationBridge(currentStage, nextStage, language);
}
