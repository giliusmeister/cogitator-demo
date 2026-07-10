import type { ThoughtUsefulness } from "../../cbt/caseModelV3";

export interface CbtCognitiveEvaluationContext {
  selectedThought?: string;
  selectedThoughtId?: string;
  completedThoughts?: string[];
  beliefBefore0to100?: number;
  evidenceFor: string[];
  evidenceAgainst: string[];
  alternativeExplanations: string[];
  distancingResponse?: string;
  usefulness?: ThoughtUsefulness;
  cognitiveDistortions: string[];
  adaptiveThoughtText?: string;
  beliefAdaptive0to100?: number;
  beliefAfter0to100?: number;
  emotionShift: Array<{
    name: string;
    before0to100?: number;
    after0to100?: number;
  }>;
}
