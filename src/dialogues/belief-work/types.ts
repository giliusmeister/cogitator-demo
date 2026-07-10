import type { CbtBeliefTypeV3 } from "../../cbt/caseModelV3";

export interface CbtBeliefWorkContext {
  selectedThoughtId?: string;
  selectedBeliefId?: string;
  downwardArrowSteps: Array<{
    question: string;
    answer: string;
  }>;
  beliefText?: string;
  beliefType?: CbtBeliefTypeV3;
  confidenceBefore?: number;
  evidenceFor: string[];
  evidenceAgainst: string[];
  alternativeExplanations: string[];
  advantages: string[];
  disadvantages: string[];
  adaptiveBeliefText?: string;
  adaptiveBeliefConfidence?: number;
  confidenceAfter?: number;
  homework?: string;
  completedBeliefIds?: string[];
}
