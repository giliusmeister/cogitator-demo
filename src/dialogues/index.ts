import type { DialogueDefinition } from "../dialogue-core/types";
import { beliefWorkDefinition } from "./belief-work/definition";
import type { CbtBeliefWorkContext } from "./belief-work/types";
import { cognitiveEvaluationDefinition } from "./cognitive-evaluation/definition";
import type { CbtCognitiveEvaluationContext } from "./cognitive-evaluation/types";
import { cbtIntakeDefinition } from "./cbt-intake/definition";
import type { CbtIntakeContext } from "./cbt-intake/types";
import { behavioralExperimentDefinition } from "./behavioral-experiment/definition";
import type { CbtBehavioralExperimentContext } from "./behavioral-experiment/types";
import { downwardArrowDefinition } from "./downward-arrow/definition";
import type { CbtDownwardArrowContext } from "./downward-arrow/types";
import { consolidationDefinition } from "./consolidation/definition";
import type { CbtConsolidationContext } from "./consolidation/types";

export type DialogueId =
  | "thought-record"
  | "cognitive-evaluation"
  | "belief-work"
  | "behavioral-experiment"
  | "downward-arrow"
  | "consolidation";

export interface DialogueContextMap {
  "thought-record": CbtIntakeContext;
  "cognitive-evaluation": CbtCognitiveEvaluationContext;
  "belief-work": CbtBeliefWorkContext;
  "behavioral-experiment": CbtBehavioralExperimentContext;
  "downward-arrow": CbtDownwardArrowContext;
  "consolidation": CbtConsolidationContext;
}

export const dialogueRegistry = {
  "thought-record": cbtIntakeDefinition,
  "cognitive-evaluation": cognitiveEvaluationDefinition,
  "belief-work": beliefWorkDefinition,
  "behavioral-experiment": behavioralExperimentDefinition,
  "downward-arrow": downwardArrowDefinition,
  "consolidation": consolidationDefinition,
} satisfies {
  [K in DialogueId]: DialogueDefinition<DialogueContextMap[K]>;
};

export function getDialogueDefinition<TDialogueId extends DialogueId>(
  dialogueId: TDialogueId,
) {
  return dialogueRegistry[dialogueId];
}
