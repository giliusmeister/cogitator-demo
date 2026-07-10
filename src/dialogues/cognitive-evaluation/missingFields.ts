import type { SessionContext } from "../../cbt/sessionContext";
import type { SessionStage } from "../../cbt/stages";
import {
  getCognitiveEvaluationThoughtRefs,
  getEffectiveSelectedThoughtId,
  getSelectedAdaptiveThought,
  getSelectedThoughtReview,
} from "./runtime";

function hasEmotionShift(sessionContext: SessionContext) {
  return (getSelectedThoughtReview(sessionContext)?.emotionShift ?? []).some(
    (item) => typeof item.after0to100 === "number",
  );
}

export function getCognitiveEvaluationMissingFields(
  sessionContext: SessionContext,
  stage: SessionStage,
): string[] {
  const review = getSelectedThoughtReview(sessionContext);
  const adaptiveThought = getSelectedAdaptiveThought(sessionContext);
  const thoughts = getCognitiveEvaluationThoughtRefs(sessionContext);
  const selectedThoughtId = getEffectiveSelectedThoughtId(sessionContext);

  switch (stage) {
    case "THOUGHT_PICK":
      return thoughts.length > 1 && !selectedThoughtId
        ? ["runtime.cognitiveEvaluation.selectedThoughtId"]
        : [];
    case "BELIEF_BEFORE":
      return typeof review?.beliefOriginalBefore === "number"
        ? []
        : ["caseDataV3.reviews[].beliefOriginalBefore"];
    case "EVIDENCE_FOR":
      return (review?.evidenceFor ?? []).length > 0 ? [] : ["caseDataV3.reviews[].evidenceFor"];
    case "EVIDENCE_AGAINST":
      return (review?.evidenceAgainst ?? []).length > 0 ? [] : ["caseDataV3.reviews[].evidenceAgainst"];
    case "ALTERNATIVE_EXPLANATIONS":
      return (review?.alternativeExplanations ?? []).length > 0
        ? []
        : ["caseDataV3.reviews[].alternativeExplanations"];
    case "DISTANCING":
      return review?.distancingAnswer ? [] : ["caseDataV3.reviews[].distancingAnswer"];
    case "USEFULNESS_CHECK":
      return review?.usefulness ? [] : ["caseDataV3.reviews[].usefulness"];
    case "ADAPTIVE_THOUGHT":
      return adaptiveThought?.text ? [] : ["caseDataV3.adaptiveThoughts[].text"];
    case "BELIEF_ADAPTIVE":
      return typeof adaptiveThought?.belief0to100 === "number"
        ? []
        : ["caseDataV3.adaptiveThoughts[].belief0to100"];
    case "BELIEF_AFTER":
      return typeof review?.beliefOriginalAfter === "number"
        ? []
        : ["caseDataV3.reviews[].beliefOriginalAfter"];
    case "EMOTION_RECHECK":
      return hasEmotionShift(sessionContext) ? [] : ["caseDataV3.reviews[].emotionShift"];
    default:
      return [];
  }
}
