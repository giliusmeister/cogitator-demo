import type { SessionContext } from "../../cbt/sessionContext";
import { normalizeWhitespace } from "../../utils/normalize";

export function prepareConsolidationContext(
  sessionContext: SessionContext,
): SessionContext {
  return {
    ...sessionContext,
    meta: {
      ...sessionContext.meta,
      stage: "CS_SKILLS",
    },
  };
}

export function extractConsolidationPatch(
  sessionContext: SessionContext,
  message: string,
): Record<string, unknown> {
  const normalized = normalizeWhitespace(message);
  const stage = sessionContext.meta.stage;

  switch (stage) {
    case "CS_SKILLS":
      return {
        learnedSkills: normalized
          .split(/[,;а еще|ещё|and also]/iu)
          .map((s) => s.trim())
          .filter(Boolean),
      };

    case "CS_STRATEGIES":
      return {
        helpfulStrategies: normalized
          .split(/[,;а еще|ещё|and also]/iu)
          .map((s) => s.trim())
          .filter(Boolean),
      };

    case "CS_PATTERNS":
      return {
        repeatedPatterns: normalized
          .split(/[,;а еще|ещё|and also]/iu)
          .map((s) => s.trim())
          .filter(Boolean),
      };

    case "CS_PRACTICE_TASKS":
      return {
        practiceTasks: normalized
          .split(/[,;а еще|ещё|and also]/iu)
          .map((s) => s.trim())
          .filter(Boolean),
      };

    case "CS_BARRIERS":
      return {
        barriers: normalized
          .split(/[,;а еще|ещё|and also]/iu)
          .map((s) => s.trim())
          .filter(Boolean),
      };

    default:
      return {};
  }
}
