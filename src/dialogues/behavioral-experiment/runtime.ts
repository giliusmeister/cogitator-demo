import type { SessionContext } from "../../cbt/sessionContext";
import { normalizeWhitespace } from "../../utils/normalize";

export function prepareBehavioralExperimentContext(
  sessionContext: SessionContext,
): SessionContext {
  return {
    ...sessionContext,
    meta: {
      ...sessionContext.meta,
      stage: "BE_THOUGHT_PICK",
    },
  };
}

export function extractBehavioralExperimentPatch(
  sessionContext: SessionContext,
  message: string,
): Record<string, unknown> {
  const normalized = normalizeWhitespace(message);
  const stage = sessionContext.meta.stage;

  switch (stage) {
    case "BE_THOUGHT_PICK":
      return { targetEntityId: normalized };

    case "BE_PREDICTION":
      return { prediction: normalized };

    case "BE_PREDICTION_PROBABILITY":
      return { predictionProbability: parseProbability(normalized) };

    case "BE_PLANNED_ACTION":
      return { plannedAction: normalized };

    case "BE_CONDITIONS":
      return { conditions: normalized };

    case "BE_SAFETY_LIMITS":
      return {
        safetyLimits: normalized
          .split(/[,;а еще|ещё|and also]/iu)
          .map((s) => s.trim())
          .filter(Boolean),
      };

    case "BE_PLANNED_DATE":
      return { plannedDate: normalized };

    case "BE_PLAN_REVIEW":
      return {};

    case "BE_OBSERVED_RESULT":
      return { observedResult: normalized, completed: true };

    case "BE_ACTUAL_OUTCOME_PROBABILITY":
      return { actualOutcomeProbability: parseProbability(normalized) };

    case "BE_LEARNING":
      return { learning: normalized };

    case "BE_BELIEF_AFTER":
      return { beliefAfter: parseProbability(normalized) };

    default:
      return {};
  }
}

function parseProbability(text: string): number | undefined {
  const match = text.match(/(\d{1,3})/);
  if (match) {
    const value = Number(match[1]);
    if (value >= 0 && value <= 100) return value;
  }
  return undefined;
}
