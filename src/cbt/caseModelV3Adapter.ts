import type { SessionContext } from "./sessionContext";
import type { CbtCaseV3 } from "./caseModelV3";

export function deriveCaseV3(sessionContext: SessionContext): CbtCaseV3 {
  return sessionContext.caseDataV3;
}

