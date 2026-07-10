import { deriveCaseV3 } from "./caseModelV3Adapter";
import {
  deriveCaseDuplicationReadModel,
} from "./caseModelV3Runtime";
import type { SessionContext } from "./sessionContext";

export interface CaseReportThoughtReadModel {
  id: string;
  text: string;
}

export interface CaseReportEmotionReadModel {
  emotion: string;
  value0to100?: number;
}

export interface CaseReportEmotionShiftReadModel {
  emotion: string;
  before0to100?: number;
  after0to100?: number;
}

export interface CaseReportReviewReadModel {
  thoughtId: string;
  thoughtText?: string;
  beliefOriginalBefore?: number;
  beliefOriginalAfter?: number;
  adaptiveThoughtId?: string;
  adaptiveThoughtText?: string;
  adaptiveThoughtSourceText?: string;
  evidenceFor: string[];
  evidenceAgainst: string[];
  alternativeExplanations: string[];
  distancingAnswer?: string;
  distancingSummary?: string;
  usefulness?: string;
  adaptiveBelief0to100?: number;
  emotionShiftTotal?: number;
  emotionShift: CaseReportEmotionShiftReadModel[];
}

export interface CaseReportBeliefStepReadModel {
  question: string;
  answer: string;
}

export interface CaseReportBeliefReviewReadModel {
  beliefId: string;
  sourceThoughtId: string;
  sourceThoughtText?: string;
  downwardArrowId?: string;
  downwardArrowSteps: CaseReportBeliefStepReadModel[];
  beliefText?: string;
  beliefType?: string;
  confidenceBefore?: number;
  confidenceAfter?: number;
  evidenceFor: string[];
  evidenceAgainst: string[];
  alternativeExplanations: string[];
  advantages: string[];
  disadvantages: string[];
  adaptiveBeliefId?: string;
  adaptiveBeliefText?: string;
  adaptiveBeliefSourceText?: string;
  adaptiveBeliefConfidence0to100?: number;
  homework?: string;
  homeworkSourceText?: string;
}

export interface CaseReportReadModel {
  problemText?: string;
  problemTriggers: string[];
  goals: string[];
  situation?: string;
  timePlacePeople?: string;
  thoughts: CaseReportThoughtReadModel[];
  emotions: CaseReportEmotionReadModel[];
  bodyReactions: string[];
  behavior?: string;
  avoidance?: string;
  safetyBehaviors: string[];
  shortTermConsequences?: string;
  longTermConsequences?: string;
  reviews: CaseReportReviewReadModel[];
  beliefReviews: CaseReportBeliefReviewReadModel[];
}

export function deriveCaseReportReadModel(sessionContext: SessionContext): CaseReportReadModel {
  const caseV3 = deriveCaseV3(sessionContext);
  const firstProblem = caseV3.problems[0];
  const firstThoughtRecord = caseV3.thoughtRecords[0];
  const duplicationReadModel = deriveCaseDuplicationReadModel(sessionContext);
  const problem = duplicationReadModel.mainComplaint;
  const thoughtRecord = duplicationReadModel.recentEpisode;
  const goals = duplicationReadModel.goals;

  return {
    problemText: firstProblem?.text ?? problem.text,
    problemTriggers: firstProblem?.triggers ?? problem.triggers,
    goals: goals.map((goal) => goal.rawText),
    situation: firstThoughtRecord?.situation ?? thoughtRecord.situation,
    timePlacePeople: firstThoughtRecord?.timePlacePeople ?? thoughtRecord.timePlacePeople,
    thoughts: firstThoughtRecord?.thoughts ?? [],
    emotions: (firstThoughtRecord?.emotions ?? []).map((emotion) => ({
      emotion: emotion.emotion,
      value0to100: emotion.value0to100,
    })),
    bodyReactions: firstThoughtRecord?.bodyReactions ?? thoughtRecord.bodyReactions,
    behavior: firstThoughtRecord?.behavior ?? thoughtRecord.behavior,
    avoidance: firstThoughtRecord?.avoidance ?? thoughtRecord.avoidance,
    safetyBehaviors: firstThoughtRecord?.safetyBehaviors ?? thoughtRecord.safetyBehaviors,
    shortTermConsequences: firstThoughtRecord?.shortTermConsequences ?? thoughtRecord.shortTermConsequences,
    longTermConsequences: firstThoughtRecord?.longTermConsequences ?? thoughtRecord.longTermConsequences,
    reviews: caseV3.reviews.map((review) => {
      const sourceThought = (firstThoughtRecord?.thoughts ?? []).find((item) => item.id === review.thoughtId);
      const adaptiveThought = caseV3.adaptiveThoughts.find((item) => item.id === review.adaptiveThoughtId);
      return {
        thoughtId: review.thoughtId,
        thoughtText: sourceThought?.text,
        beliefOriginalBefore: review.beliefOriginalBefore,
        beliefOriginalAfter: review.beliefOriginalAfter,
        adaptiveThoughtId: review.adaptiveThoughtId,
        adaptiveThoughtText: adaptiveThought?.text,
        adaptiveThoughtSourceText: adaptiveThought?.sourceText,
        evidenceFor: review.evidenceFor,
        evidenceAgainst: review.evidenceAgainst,
        alternativeExplanations: review.alternativeExplanations,
        distancingAnswer: review.distancingAnswer,
        distancingSummary: review.distancingSummary,
        usefulness: review.usefulness,
        adaptiveBelief0to100: adaptiveThought?.belief0to100,
        emotionShiftTotal: review.outcome.emotionShiftTotal,
        emotionShift: review.emotionShift.map((item) => ({
          emotion: item.emotion,
          before0to100: item.before0to100,
          after0to100: item.after0to100,
        })),
      };
    }),
    beliefReviews: caseV3.beliefReviews.map((review) => {
      const belief = caseV3.beliefs.find((item) => item.id === review.beliefId);
      const sourceThought = (firstThoughtRecord?.thoughts ?? []).find((item) => item.id === belief?.sourceThoughtId);
      const downwardArrow = caseV3.downwardArrows.find((item) => item.resultBeliefId === review.beliefId);
      const adaptiveBelief = caseV3.adaptiveBeliefs.find((item) => item.id === review.newBeliefId);

      return {
        beliefId: review.beliefId,
        sourceThoughtId: belief?.sourceThoughtId ?? "",
        sourceThoughtText: sourceThought?.text,
        downwardArrowId: downwardArrow?.id,
        downwardArrowSteps: downwardArrow?.steps.map((step) => ({
          question: step.question,
          answer: step.answer,
        })) ?? [],
        beliefText: belief?.text,
        beliefType: belief?.type,
        confidenceBefore: review.confidenceBefore ?? belief?.confidence0to100,
        confidenceAfter: review.confidenceAfter,
        evidenceFor: review.evidenceFor,
        evidenceAgainst: review.evidenceAgainst,
        alternativeExplanations: review.alternativeExplanations,
        advantages: review.advantages,
        disadvantages: review.disadvantages,
        adaptiveBeliefId: adaptiveBelief?.id,
        adaptiveBeliefText: adaptiveBelief?.text,
        adaptiveBeliefSourceText: adaptiveBelief?.sourceText,
        adaptiveBeliefConfidence0to100: adaptiveBelief?.confidence0to100,
        homework: caseV3.behavioralExperiments.find((item) => item.beliefId === review.beliefId)?.action,
        homeworkSourceText: caseV3.behavioralExperiments.find((item) => item.beliefId === review.beliefId)?.sourceActionText,
      };
    }),
  };
}
