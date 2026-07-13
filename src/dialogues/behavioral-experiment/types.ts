export interface CbtBehavioralExperimentContext {
  selectedThoughtId?: string;
  selectedEntityType?: "automaticThought" | "belief";
  prediction?: string;
  predictionProbability?: number;
  plannedAction?: string;
  conditions?: string;
  safetyLimits: string[];
  safetyBehaviorsToReduce: string[];
  plannedDate?: string;
  completed?: boolean;
  observedResult?: string;
  actualOutcomeProbability?: number;
  learning?: string;
  beliefBefore?: number;
  beliefAfter?: number;
  stepsMode: "plan" | "results";
}
