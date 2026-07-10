export interface CbtIntakeContext {
  currentState: {
    score0to100?: number;
    mainEmotions: string[];
    weekSummary?: string;
    positiveChanges?: string;
    worseningFactors?: string;
  };
  expectations: {
    fromTherapist?: string;
    fromTherapy?: string;
    doubts?: string;
    previousTherapyExperience?: string;
  };
  agendaItems: string[];
}
