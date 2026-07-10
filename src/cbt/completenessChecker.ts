import type { SessionContext } from "./sessionContext";
import type { SessionStage } from "./stages";
import { getCbtMissingFields } from "../dialogues/cbt-intake/missingFields";

export function getMissingFields(
  sessionContext: SessionContext,
  stage: SessionStage,
): string[] {
  return getCbtMissingFields(sessionContext, stage);
}
