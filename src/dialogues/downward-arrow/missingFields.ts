import type { SessionContext } from "../../cbt/sessionContext";
import { listDownwardArrowsFromCase } from "../../cbt/caseModelV3Runtime";

export function getDownwardArrowMissingFields(
  sessionContext: SessionContext,
  stageId: string,
): string[] {
  const arrows = listDownwardArrowsFromCase(sessionContext);
  const latest = arrows[arrows.length - 1];
  const fields: string[] = [];

  switch (stageId) {
    case "DA_THOUGHT_PICK":
      if (!latest?.sourceThoughtId) fields.push("sourceThoughtId");
      break;
    case "DA_ARROW":
      if (!latest?.steps?.length) fields.push("steps");
      break;
    case "DA_CANDIDATE_BELIEF":
      break;
    case "DA_BELIEF_LEVEL":
      break;
    case "DA_CONFIRM":
      break;
  }

  return fields;
}
