import type { SessionContext } from "../../cbt/sessionContext";
import type { SessionStage } from "../../cbt/stages";
import {
  getBeliefWorkThoughtRefs,
  getSelectedAdaptiveBelief,
  getSelectedBelief,
  getSelectedBeliefHomework,
  getSelectedBeliefReview,
  getSelectedDownwardArrow,
  getEffectiveSelectedBeliefThoughtId,
  isSelectedBeliefTypeConfirmed,
} from "./runtime";

export function getBeliefWorkMissingFields(
  sessionContext: SessionContext,
  stage: SessionStage,
): string[] {
  const thoughtRefs = getBeliefWorkThoughtRefs(sessionContext);
  const selectedThoughtId = getEffectiveSelectedBeliefThoughtId(sessionContext);
  const arrow = getSelectedDownwardArrow(sessionContext);
  const belief = getSelectedBelief(sessionContext);
  const review = getSelectedBeliefReview(sessionContext);
  const adaptiveBelief = getSelectedAdaptiveBelief(sessionContext);
  const homework = getSelectedBeliefHomework(sessionContext);
  const beliefTypeConfirmed = isSelectedBeliefTypeConfirmed(sessionContext);

  switch (stage) {
    case "BELIEF_WORK_THOUGHT_PICK":
      return thoughtRefs.length > 1 && !selectedThoughtId
        ? ["runtime.beliefWork.selectedThoughtId"]
        : [];
    case "DOWNWARD_ARROW":
      return (arrow?.steps ?? []).length > 0 ? [] : ["caseDataV3.downwardArrows[].steps"];
    case "BELIEF_TEXT":
      return belief?.text ? [] : ["caseDataV3.beliefs[].text"];
    case "BELIEF_TYPE":
      return belief?.type && beliefTypeConfirmed ? [] : ["caseDataV3.beliefs[].type"];
    case "BELIEF_CONFIDENCE_BEFORE":
      return typeof review?.confidenceBefore === "number"
        ? []
        : ["caseDataV3.beliefReviews[].confidenceBefore"];
    case "BELIEF_EVIDENCE_FOR":
      return (review?.evidenceFor ?? []).length > 0 ? [] : ["caseDataV3.beliefReviews[].evidenceFor"];
    case "BELIEF_EVIDENCE_AGAINST":
      return (review?.evidenceAgainst ?? []).length > 0 ? [] : ["caseDataV3.beliefReviews[].evidenceAgainst"];
    case "BELIEF_ALTERNATIVES":
      return (review?.alternativeExplanations ?? []).length > 0 ? [] : ["caseDataV3.beliefReviews[].alternativeExplanations"];
    case "BELIEF_ADVANTAGES":
      return (review?.advantages ?? []).length > 0 ? [] : ["caseDataV3.beliefReviews[].advantages"];
    case "BELIEF_DISADVANTAGES":
      return (review?.disadvantages ?? []).length > 0 ? [] : ["caseDataV3.beliefReviews[].disadvantages"];
    case "ADAPTIVE_BELIEF":
      return adaptiveBelief?.text ? [] : ["caseDataV3.adaptiveBeliefs[].text"];
    case "ADAPTIVE_BELIEF_CONFIDENCE":
      return typeof adaptiveBelief?.confidence0to100 === "number"
        ? []
        : ["caseDataV3.adaptiveBeliefs[].confidence0to100"];
    case "BELIEF_CONFIDENCE_AFTER":
      return typeof review?.confidenceAfter === "number"
        ? []
        : ["caseDataV3.beliefReviews[].confidenceAfter"];
    case "BELIEF_HOMEWORK":
      return homework?.action ? [] : ["caseDataV3.behavioralExperiments[].action"];
    default:
      return [];
  }
}
