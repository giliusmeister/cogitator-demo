export interface CbtDownwardArrowContext {
  sourceThoughtId?: string;
  sourceEntityType?: "automaticThought" | "adaptiveThought" | "belief";
  steps: Array<{
    questionType:
      | "if_true_then"
      | "meaning"
      | "worst_part"
      | "self_meaning"
      | "world_meaning"
      | "other_people_meaning";
    question: string;
    answer: string;
  }>;
  candidateBelief?: string;
  candidateBeliefLevel?: "intermediate" | "core" | "uncertain";
  beliefConfirmed?: boolean;
  stopReason?:
    | "belief_identified"
    | "repetition"
    | "strong_emotional_activation"
    | "client_declined"
    | "insufficient_access";
}
