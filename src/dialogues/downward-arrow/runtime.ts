import type { SessionContext } from "../../cbt/sessionContext";
import { normalizeWhitespace } from "../../utils/normalize";

export function prepareDownwardArrowContext(
  sessionContext: SessionContext,
): SessionContext {
  return {
    ...sessionContext,
    meta: {
      ...sessionContext.meta,
      stage: "DA_THOUGHT_PICK",
    },
  };
}

export function extractDownwardArrowPatch(
  sessionContext: SessionContext,
  message: string,
): Record<string, unknown> {
  const normalized = normalizeWhitespace(message);
  const stage = sessionContext.meta.stage;

  switch (stage) {
    case "DA_THOUGHT_PICK":
      return { sourceThoughtId: normalized };

    case "DA_ARROW":
      return {
        steps: [
          {
            questionType: "meaning",
            question: "Что это значит?",
            answer: normalized,
          },
        ],
      };

    case "DA_CANDIDATE_BELIEF":
      return { candidateBelief: normalized };

    case "DA_BELIEF_LEVEL": {
      const lower = normalized.toLowerCase();
      let level: "intermediate" | "core" | "uncertain" = "uncertain";
      if (lower.includes("глубин") || lower.includes("core") || lower.includes("я плох") || lower.includes("я не") || lower.includes("я никчём")) {
        level = "core";
      } else if (lower.includes("промежуточ") || lower.includes("intermediate") || lower.includes("должен") || lower.includes("должна") || lower.includes("must") || lower.includes("should")) {
        level = "intermediate";
      }
      return { candidateBeliefLevel: level };
    }

    case "DA_CONFIRM": {
      const lower = normalized.toLowerCase();
      const confirmed = lower.includes("да") || lower.includes("yes") || lower.includes("соглас") || lower.includes("agree") || lower.includes("влияет");
      return { beliefConfirmed: confirmed };
    }

    default:
      return {};
  }
}
