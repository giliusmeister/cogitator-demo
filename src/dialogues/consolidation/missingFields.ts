import type { SessionContext } from "../../cbt/sessionContext";

export function getConsolidationMissingFields(
  _sessionContext: SessionContext,
  stageId: string,
): string[] {
  const fields: string[] = [];

  switch (stageId) {
    case "CS_SKILLS":
      fields.push("learnedSkills");
      break;
    case "CS_STRATEGIES":
      fields.push("helpfulStrategies");
      break;
    case "CS_PATTERNS":
      fields.push("repeatedPatterns");
      break;
    case "CS_PRACTICE_TASKS":
      fields.push("practiceTasks");
      break;
    case "CS_BARRIERS":
      fields.push("barriers");
      break;
  }

  return fields;
}
