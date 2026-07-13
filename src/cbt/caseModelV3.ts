export type ThoughtUsefulness = "helps" | "mixed" | "neutral" | "hinders";

export type CbtSchemaVersionV3 = 3;

export interface CbtProblemV3 {
  id: string;
  text: string;
  triggers: string[];
  onset?: string;
  frequency?: string;
  whatHelps?: string;
  whatWorsens?: string;
}

export interface CbtGoalV3 {
  id: string;
  text: string;
  behavioralVersion?: string;
  timeframe?: string;
}

export interface CbtThoughtV3 {
  id: string;
  text: string;
}

export interface CbtEmotionMeasureV3 {
  id: string;
  emotion: string;
  value0to100?: number;
}

export interface CbtThoughtRecordV3 {
  id: string;
  sessionId: string;
  problemId?: string;
  situation?: string;
  timePlacePeople?: string;
  thoughts: CbtThoughtV3[];
  meaning?: string;
  emotions: CbtEmotionMeasureV3[];
  bodyReactions: string[];
  behavior?: string;
  avoidance?: string;
  safetyBehaviors: string[];
  shortTermConsequences?: string;
  longTermConsequences?: string;
}

export interface CbtAdaptiveThoughtV3 {
  id: string;
  sessionId: string;
  thoughtId: string;
  text: string;
  sourceText?: string;
  belief0to100?: number;
}

export type CbtBeliefTypeV3 = "intermediate" | "core";

export interface CbtBeliefV3 {
  id: string;
  sessionId: string;
  sourceThoughtId: string;
  type: CbtBeliefTypeV3;
  text: string;
  confidence0to100?: number;
}

export interface CbtEmotionShiftV3 {
  emotion: string;
  before0to100?: number;
  after0to100?: number;
}

export interface CbtThoughtReviewOutcomeV3 {
  beliefShift?: number;
  adaptiveBelief0to100?: number;
  emotionShiftTotal?: number;
  changed: boolean;
}

export interface CbtThoughtReviewV3 {
  id: string;
  sessionId: string;
  thoughtId: string;
  beliefOriginalBefore?: number;
  evidenceFor: string[];
  evidenceAgainst: string[];
  alternativeExplanations: string[];
  distancingAnswer?: string;
  distancingSummary?: string;
  usefulness?: ThoughtUsefulness;
  adaptiveThoughtId?: string;
  beliefOriginalAfter?: number;
  emotionShift: CbtEmotionShiftV3[];
  outcome: CbtThoughtReviewOutcomeV3;
}

export interface CbtBeliefReviewV3 {
  id: string;
  sessionId: string;
  beliefId: string;
  confidenceBefore?: number;
  confidenceAfter?: number;
  evidenceFor: string[];
  evidenceAgainst: string[];
  alternativeExplanations: string[];
  advantages: string[];
  disadvantages: string[];
  rationalResponse?: string;
  newBeliefId?: string;
}

export interface CbtAdaptiveBeliefV3 {
  id: string;
  sessionId: string;
  sourceBeliefId: string;
  text: string;
  sourceText?: string;
  confidence0to100?: number;
}

export type CbtMetricEntityTypeV3 = "thought" | "adaptiveThought" | "emotion" | "belief" | "adaptiveBelief";
export type CbtMetricMeasureV3 = "belief" | "intensity";
export type CbtMetricPhaseV3 =
  | "recorded"
  | "review_before"
  | "review_after"
  | "adaptive"
  | "belief_before"
  | "belief_after"
  | "adaptive_belief";

export interface CbtMetricV3 {
  id: string;
  sessionId: string;
  timestamp: string;
  entityType: CbtMetricEntityTypeV3;
  entityId: string;
  measure: CbtMetricMeasureV3;
  value0to100: number;
  phase: CbtMetricPhaseV3;
}

export interface CbtSessionV3 {
  id: string;
  completedProtocols: string[];
}

export interface CbtBehavioralExperimentV3 {
  id: string;
  sessionId: string;
  thoughtId?: string;
  beliefId?: string;
  adaptiveBeliefId?: string;
  kind?: "behavioralExperiment" | "observation" | "repetition" | "confirmationDiary";
  goal?: string;
  prediction?: string;
  action?: string;
  sourceActionText?: string;
  result?: string;
  learning?: string;
}

export interface CbtDownwardArrowV3 {
  id: string;
  sessionId: string;
  sourceThoughtId: string;
  steps: Array<{
    question: string;
    answer: string;
  }>;
  resultBeliefId?: string;
}

export interface CbtProgressV3 {
  completedProtocols: string[];
  observationCount: number;
  wins: string[];
  blockers: string[];
}

export interface CbtRiskStateV3 {
  suicidalThoughts: "yes" | "no" | "unclear" | "unknown";
  selfHarm: "yes" | "no" | "unclear" | "unknown";
  dangerToOthers: "yes" | "no" | "unclear" | "unknown";
  alcoholOrDrugs: "yes" | "no" | "unclear" | "unknown";
  medication: "yes" | "no" | "unclear" | "unknown";
  crisisNotes?: string;
}

export interface CbtExpectationsV3 {
  fromTherapist?: string;
  fromTherapy?: string;
  doubts?: string;
  previousTherapyExperience?: string;
}

export interface CbtCurrentStateV3 {
  score0to100?: number;
  mainEmotions: string[];
  weekSummary?: string;
  positiveChanges?: string;
  worseningFactors?: string;
}

export interface CbtCaseV3 {
  schemaVersion: CbtSchemaVersionV3;
  sessions: CbtSessionV3[];
  problems: CbtProblemV3[];
  goals: CbtGoalV3[];
  thoughtRecords: CbtThoughtRecordV3[];
  reviews: CbtThoughtReviewV3[];
  adaptiveThoughts: CbtAdaptiveThoughtV3[];
  beliefs: CbtBeliefV3[];
  beliefReviews: CbtBeliefReviewV3[];
  adaptiveBeliefs: CbtAdaptiveBeliefV3[];
  metrics: CbtMetricV3[];
  behavioralExperiments: CbtBehavioralExperimentV3[];
  downwardArrows: CbtDownwardArrowV3[];
  progress: CbtProgressV3;
  risks?: CbtRiskStateV3;
  expectations?: CbtExpectationsV3;
  currentState?: CbtCurrentStateV3;
  agendaItems?: string[];
}

export function createEmptyCbtCaseV3(): CbtCaseV3 {
  return {
    schemaVersion: 3,
    sessions: [],
    problems: [],
    goals: [],
    thoughtRecords: [],
    reviews: [],
    adaptiveThoughts: [],
    beliefs: [],
    beliefReviews: [],
    adaptiveBeliefs: [],
    metrics: [],
    behavioralExperiments: [],
    downwardArrows: [],
    progress: {
      completedProtocols: [],
      observationCount: 0,
      wins: [],
      blockers: [],
    },
    risks: {
      suicidalThoughts: "unknown",
      selfHarm: "unknown",
      dangerToOthers: "unknown",
      alcoholOrDrugs: "unknown",
      medication: "unknown",
    },
    expectations: {},
    currentState: {
      mainEmotions: [],
    },
    agendaItems: [],
  };
}
