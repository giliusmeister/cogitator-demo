import type { SessionContext } from "../../cbt/sessionContext";
import { listBehavioralExperimentsFromCase } from "../../cbt/caseModelV3Runtime";

export function getBehavioralExperimentMissingFields(
  sessionContext: SessionContext,
  stageId: string,
): string[] {
  const experiments = listBehavioralExperimentsFromCase(sessionContext);
  const latest = experiments[experiments.length - 1];
  const fields: string[] = [];

  switch (stageId) {
    case "BE_THOUGHT_PICK":
      if (!latest?.thoughtId && !latest?.beliefId) fields.push("targetEntityId");
      break;
    case "BE_PREDICTION":
      if (!latest?.prediction) fields.push("prediction");
      break;
    case "BE_PREDICTION_PROBABILITY":
      break;
    case "BE_PLANNED_ACTION":
      if (!latest?.action) fields.push("plannedAction");
      break;
    case "BE_CONDITIONS":
      break;
    case "BE_SAFETY_LIMITS":
      break;
    case "BE_PLANNED_DATE":
      break;
    case "BE_PLAN_REVIEW":
      break;
    case "BE_OBSERVED_RESULT":
      if (!latest?.result) fields.push("observedResult");
      break;
    case "BE_ACTUAL_OUTCOME_PROBABILITY":
      break;
    case "BE_LEARNING":
      if (!latest?.learning) fields.push("learning");
      break;
    case "BE_BELIEF_AFTER":
      break;
  }

  return fields;
}
