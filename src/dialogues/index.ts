import type { DialogueDefinition } from "../dialogue-core/types";
import { beliefWorkDefinition } from "./belief-work/definition";
import type { CbtBeliefWorkContext } from "./belief-work/types";
import { cognitiveEvaluationDefinition } from "./cognitive-evaluation/definition";
import type { CbtCognitiveEvaluationContext } from "./cognitive-evaluation/types";
import { cbtIntakeDefinition } from "./cbt-intake/definition";
import type { CbtIntakeContext } from "./cbt-intake/types";

export type DialogueId = "thought-record" | "cognitive-evaluation" | "belief-work";

export interface DialogueContextMap {
  "thought-record": CbtIntakeContext;
  "cognitive-evaluation": CbtCognitiveEvaluationContext;
  "belief-work": CbtBeliefWorkContext;
}

export const dialogueRegistry = {
  "thought-record": cbtIntakeDefinition,
  "cognitive-evaluation": cognitiveEvaluationDefinition,
  "belief-work": beliefWorkDefinition,
} satisfies {
  [K in DialogueId]: DialogueDefinition<DialogueContextMap[K]>;
};

export function getDialogueDefinition<TDialogueId extends DialogueId>(
  dialogueId: TDialogueId,
) {
  return dialogueRegistry[dialogueId];
}
