import type {
  CbtAdaptiveBeliefV3,
  CbtAdaptiveThoughtV3,
  CbtBeliefReviewV3,
  CbtBeliefV3,
  CbtCaseV3,
  CbtDownwardArrowV3,
  CbtMetricPhaseV3,
  CbtMetricV3,
  CbtThoughtReviewV3,
} from "./caseModelV3";
import { createEmptyCbtCaseV3 } from "./caseModelV3";
import type { SessionContext } from "./sessionContext";

export interface CaseProblemView {
  text?: string;
  onset?: string;
  frequency?: string;
  triggers: string[];
  whatHelps?: string;
  whatWorsens?: string;
}

export interface CaseThoughtRecordView {
  situation?: string;
  timePlacePeople?: string;
  thoughts: string[];
  meaning?: string;
  emotions: Array<{ name: string; intensity0to100?: number }>;
  bodyReactions: string[];
  behavior?: string;
  avoidance?: string;
  safetyBehaviors: string[];
  shortTermConsequences?: string;
  longTermConsequences?: string;
}

export interface CaseGoalView {
  rawText: string;
  behavioralVersion?: string;
  timeframe?: string;
}

export interface CaseDuplicationReadModel {
  mainComplaint: CaseProblemView;
  recentEpisode: CaseThoughtRecordView;
  goals: CaseGoalView[];
}

export interface BeliefWorkRuntimeState {
  selectedThoughtId?: string;
  selectedBeliefId?: string;
  downwardArrowAttemptCount?: number;
  beliefTypeConfirmed?: boolean;
  beliefTextAttemptCount?: number;
  beliefTypeAttemptCount?: number;
  beliefConfidenceBeforeAttemptCount?: number;
  beliefConfidenceAfterAttemptCount?: number;
  beliefEvidenceForAttemptCount?: number;
  beliefEvidenceAgainstAttemptCount?: number;
  beliefAlternativesAttemptCount?: number;
  beliefAdvantagesAttemptCount?: number;
  beliefDisadvantagesAttemptCount?: number;
  completedBeliefIds: string[];
}

function getNormalizedCaseDataV3(sessionContext: SessionContext): CbtCaseV3 {
  const rawCase = sessionContext.caseDataV3;
  const emptyCase = createEmptyCbtCaseV3();

  if (!rawCase) {
    return emptyCase;
  }

  return {
    ...emptyCase,
    ...rawCase,
    sessions: rawCase.sessions ?? emptyCase.sessions,
    problems: rawCase.problems ?? emptyCase.problems,
    goals: rawCase.goals ?? emptyCase.goals,
    thoughtRecords: rawCase.thoughtRecords ?? emptyCase.thoughtRecords,
    reviews: rawCase.reviews ?? emptyCase.reviews,
    adaptiveThoughts: rawCase.adaptiveThoughts ?? emptyCase.adaptiveThoughts,
    beliefs: rawCase.beliefs ?? emptyCase.beliefs,
    beliefReviews: rawCase.beliefReviews ?? emptyCase.beliefReviews,
    adaptiveBeliefs: rawCase.adaptiveBeliefs ?? emptyCase.adaptiveBeliefs,
    metrics: rawCase.metrics ?? emptyCase.metrics,
    behavioralExperiments: rawCase.behavioralExperiments ?? emptyCase.behavioralExperiments,
    downwardArrows: rawCase.downwardArrows ?? emptyCase.downwardArrows,
    progress: {
      ...emptyCase.progress,
      ...rawCase.progress,
      completedProtocols: rawCase.progress?.completedProtocols ?? emptyCase.progress.completedProtocols,
      wins: rawCase.progress?.wins ?? emptyCase.progress.wins,
      blockers: rawCase.progress?.blockers ?? emptyCase.progress.blockers,
    },
  };
}

function createMetricId(index: number) {
  return `MT${String(index + 1).padStart(3, "0")}`;
}

function metricTimestamp() {
  return new Date().toISOString();
}

function getPrimarySessionId(baseCase: CbtCaseV3) {
  return baseCase.sessions[0]?.id ?? "S1";
}

function getPrimaryProblemId(baseCase: CbtCaseV3) {
  return baseCase.problems[0]?.id ?? "PR1";
}

function getPrimaryProblemRecord(baseCase: CbtCaseV3) {
  return baseCase.problems[0];
}

function getPrimaryThoughtRecordRecord(baseCase: CbtCaseV3) {
  return baseCase.thoughtRecords[0];
}

function pushMetric(
  metrics: CbtMetricV3[],
  sessionId: string,
  entityType: CbtMetricV3["entityType"],
  entityId: string,
  measure: CbtMetricV3["measure"],
  value0to100: number,
  phase: CbtMetricPhaseV3,
) {
  metrics.push({
    id: createMetricId(metrics.length),
    sessionId,
    timestamp: metricTimestamp(),
    entityType,
    entityId,
    measure,
    value0to100,
    phase,
  });
}

function buildThoughtEvaluationMetrics(
  sessionId: string,
  reviews: CbtThoughtReviewV3[],
  adaptiveThoughts: CbtAdaptiveThoughtV3[],
): CbtMetricV3[] {
  const metrics: CbtMetricV3[] = [];

  reviews.forEach((review) => {
    if (typeof review.beliefOriginalBefore === "number") {
      pushMetric(metrics, sessionId, "thought", review.thoughtId, "belief", review.beliefOriginalBefore, "review_before");
    }

    if (typeof review.beliefOriginalAfter === "number") {
      pushMetric(metrics, sessionId, "thought", review.thoughtId, "belief", review.beliefOriginalAfter, "review_after");
    }

    review.emotionShift.forEach((shift) => {
      if (typeof shift.before0to100 === "number") {
        pushMetric(metrics, sessionId, "emotion", shift.emotion, "intensity", shift.before0to100, "review_before");
      }

      if (typeof shift.after0to100 === "number") {
        pushMetric(metrics, sessionId, "emotion", shift.emotion, "intensity", shift.after0to100, "review_after");
      }
    });
  });

  adaptiveThoughts.forEach((thought) => {
    if (typeof thought.belief0to100 !== "number") {
      return;
    }

    pushMetric(metrics, sessionId, "adaptiveThought", thought.id, "belief", thought.belief0to100, "adaptive");
  });

  return metrics;
}

function buildBeliefWorkMetrics(
  sessionId: string,
  beliefs: CbtBeliefV3[],
  beliefReviews: CbtBeliefReviewV3[],
  adaptiveBeliefs: CbtAdaptiveBeliefV3[],
): CbtMetricV3[] {
  const metrics: CbtMetricV3[] = [];

  beliefs.forEach((belief) => {
    if (typeof belief.confidence0to100 !== "number") {
      return;
    }

    pushMetric(metrics, sessionId, "belief", belief.id, "belief", belief.confidence0to100, "belief_before");
  });

  beliefReviews.forEach((review) => {
    if (typeof review.confidenceBefore === "number") {
      pushMetric(metrics, sessionId, "belief", review.beliefId, "belief", review.confidenceBefore, "belief_before");
    }

    if (typeof review.confidenceAfter === "number") {
      pushMetric(metrics, sessionId, "belief", review.beliefId, "belief", review.confidenceAfter, "belief_after");
    }
  });

  adaptiveBeliefs.forEach((belief) => {
    if (typeof belief.confidence0to100 !== "number") {
      return;
    }

    pushMetric(metrics, sessionId, "adaptiveBelief", belief.id, "belief", belief.confidence0to100, "adaptive_belief");
  });

  return metrics;
}

function buildCaseMetrics(
  sessionId: string,
  reviews: CbtThoughtReviewV3[],
  adaptiveThoughts: CbtAdaptiveThoughtV3[],
  beliefs: CbtBeliefV3[],
  beliefReviews: CbtBeliefReviewV3[],
  adaptiveBeliefs: CbtAdaptiveBeliefV3[],
) {
  return [
    ...buildThoughtEvaluationMetrics(sessionId, reviews, adaptiveThoughts),
    ...buildBeliefWorkMetrics(sessionId, beliefs, beliefReviews, adaptiveBeliefs),
  ].map((metric, index) => ({
    ...metric,
    id: createMetricId(index),
  }));
}

export function getProblemFromCase(sessionContext: SessionContext): CaseProblemView {
  const problem = getPrimaryProblemRecord(getNormalizedCaseDataV3(sessionContext));
  return {
    text: problem?.text,
    onset: problem?.onset,
    frequency: problem?.frequency,
    triggers: problem?.triggers ?? [],
    whatHelps: problem?.whatHelps,
    whatWorsens: problem?.whatWorsens,
  };
}

export function getThoughtRecordFromCase(sessionContext: SessionContext): CaseThoughtRecordView {
  const thoughtRecord = getPrimaryThoughtRecordRecord(getNormalizedCaseDataV3(sessionContext));
  return {
    situation: thoughtRecord?.situation,
    timePlacePeople: thoughtRecord?.timePlacePeople,
    thoughts: thoughtRecord?.thoughts.map((thought) => thought.text) ?? [],
    meaning: thoughtRecord?.meaning,
    emotions: thoughtRecord?.emotions.map((emotion) => ({
      name: emotion.emotion,
      intensity0to100: emotion.value0to100,
    })) ?? [],
    bodyReactions: thoughtRecord?.bodyReactions ?? [],
    behavior: thoughtRecord?.behavior,
    avoidance: thoughtRecord?.avoidance,
    safetyBehaviors: thoughtRecord?.safetyBehaviors ?? [],
    shortTermConsequences: thoughtRecord?.shortTermConsequences,
    longTermConsequences: thoughtRecord?.longTermConsequences,
  };
}

export function getGoalsFromCase(sessionContext: SessionContext): CaseGoalView[] {
  return getNormalizedCaseDataV3(sessionContext).goals.map((goal) => ({
    rawText: goal.text,
    behavioralVersion: goal.behavioralVersion,
    timeframe: goal.timeframe,
  }));
}

export function deriveCaseDuplicationReadModel(
  sessionContext: SessionContext,
): CaseDuplicationReadModel {
  return {
    mainComplaint: getProblemFromCase(sessionContext),
    recentEpisode: getThoughtRecordFromCase(sessionContext),
    goals: getGoalsFromCase(sessionContext),
  };
}

export function stripLegacyDuplicationFields<T extends object>(sessionContext: T): T {
  const {
    mainComplaint: _mainComplaint,
    recentEpisode: _recentEpisode,
    goals: _goals,
    ...sanitized
  } = sessionContext as T & {
    mainComplaint?: unknown;
    recentEpisode?: unknown;
    goals?: unknown;
  };

  return sanitized as T;
}

export function updateProblemInCase(
  sessionContext: SessionContext,
  patch: Partial<CaseProblemView>,
): SessionContext {
  const current = getProblemFromCase(sessionContext);
  const baseCase = getNormalizedCaseDataV3(sessionContext);
  const next = {
    ...current,
    ...patch,
    triggers: patch.triggers ?? current.triggers,
  };

  return {
    ...sessionContext,
    caseDataV3: {
      ...baseCase,
      problems: next.text
        ? [{
            id: getPrimaryProblemId(baseCase),
            text: next.text,
            onset: next.onset,
            frequency: next.frequency,
            triggers: next.triggers,
            whatHelps: next.whatHelps,
            whatWorsens: next.whatWorsens,
          }]
        : [],
    },
  };
}

export function updateThoughtRecordInCase(
  sessionContext: SessionContext,
  patch: Partial<CaseThoughtRecordView>,
): SessionContext {
  const current = getThoughtRecordFromCase(sessionContext);
  const next = {
    ...current,
    ...patch,
    thoughts: patch.thoughts ?? current.thoughts,
    emotions: patch.emotions ?? current.emotions,
    bodyReactions: patch.bodyReactions ?? current.bodyReactions,
    safetyBehaviors: patch.safetyBehaviors ?? current.safetyBehaviors,
  };
  const baseCase = getNormalizedCaseDataV3(sessionContext);
  const existingThoughtRecord = getPrimaryThoughtRecordRecord(baseCase);
  const sessionId = getPrimarySessionId(baseCase);
  const problemId = getPrimaryProblemRecord(baseCase)?.id;

  return {
    ...sessionContext,
    caseDataV3: {
      ...baseCase,
      thoughtRecords: [{
        id: existingThoughtRecord?.id ?? "TR1",
        sessionId,
        problemId,
        situation: next.situation,
        timePlacePeople: next.timePlacePeople,
        thoughts: next.thoughts.map((text, index) => ({
          id: existingThoughtRecord?.thoughts[index]?.id ?? `AT${index + 1}`,
          text,
        })),
        meaning: next.meaning,
        emotions: next.emotions.map((emotion, index) => ({
          id: existingThoughtRecord?.emotions[index]?.id ?? `EM${index + 1}`,
          emotion: emotion.name,
          value0to100: emotion.intensity0to100,
        })),
        bodyReactions: [...next.bodyReactions],
        behavior: next.behavior,
        avoidance: next.avoidance,
        safetyBehaviors: [...next.safetyBehaviors],
        shortTermConsequences: next.shortTermConsequences,
        longTermConsequences: next.longTermConsequences,
      }],
    },
  };
}

export function replaceGoalsInCase(
  sessionContext: SessionContext,
  goals: CaseGoalView[],
): SessionContext {
  const baseCase = getNormalizedCaseDataV3(sessionContext);

  return {
    ...sessionContext,
    caseDataV3: {
      ...baseCase,
      goals: goals
        .filter((goal) => goal.rawText.trim().length > 0)
        .map((goal, index) => ({
          id: baseCase.goals[index]?.id ?? `GO${index + 1}`,
          text: goal.rawText,
          behavioralVersion: goal.behavioralVersion,
          timeframe: goal.timeframe,
        })),
    },
  };
}

function createBaseCaseV3(sessionContext: SessionContext): CbtCaseV3 {
  const baseCase = getNormalizedCaseDataV3(sessionContext);
  const sessionId = getPrimarySessionId(baseCase);
  const completedProtocols = new Set(baseCase.progress.completedProtocols);
  if (getThoughtRecordFromCase(sessionContext).thoughts.length > 0) {
    completedProtocols.add("ThoughtRecord");
  }
  if (baseCase.reviews.length > 0 || baseCase.adaptiveThoughts.length > 0) {
    completedProtocols.add("ThoughtEvaluation");
  }
  if (
    baseCase.downwardArrows.length > 0 ||
    baseCase.beliefs.length > 0 ||
    baseCase.beliefReviews.length > 0 ||
    baseCase.adaptiveBeliefs.length > 0
  ) {
    completedProtocols.add("BeliefWork");
  }

  return {
    ...baseCase,
    sessions: [
      {
        id: sessionId,
        completedProtocols: Array.from(completedProtocols),
      },
    ],
    progress: {
      ...baseCase.progress,
      completedProtocols: Array.from(completedProtocols),
      observationCount:
        getThoughtRecordFromCase(sessionContext).thoughts.length +
        getThoughtRecordFromCase(sessionContext).emotions.length +
        getThoughtRecordFromCase(sessionContext).bodyReactions.length,
    },
  };
}

function withReviewOutcome(
  review: CbtThoughtReviewV3,
  adaptiveBelief0to100: number | undefined,
): CbtThoughtReviewV3 {
  const beliefShift =
    typeof review.beliefOriginalBefore === "number" && typeof review.beliefOriginalAfter === "number"
      ? review.beliefOriginalAfter - review.beliefOriginalBefore
      : undefined;
  const emotionShiftTotal = review.emotionShift.reduce((sum, item) => {
    if (typeof item.before0to100 !== "number" || typeof item.after0to100 !== "number") {
      return sum;
    }

    return sum + (item.after0to100 - item.before0to100);
  }, 0);

  return {
    ...review,
    outcome: {
      beliefShift,
      adaptiveBelief0to100,
      emotionShiftTotal: review.emotionShift.length > 0 ? emotionShiftTotal : undefined,
      changed: beliefShift !== 0 || emotionShiftTotal !== 0,
    },
  };
}

export function syncCaseV3FromSessionContext(sessionContext: SessionContext): SessionContext {
  const updatedCase = createBaseCaseV3(sessionContext);

  // Sync top-level fields into caseDataV3 (top-level is the runtime write target,
  // caseDataV3 is the snapshot source of truth)
  if (sessionContext.risks) {
    updatedCase.risks = sessionContext.risks;
  }
  if (sessionContext.expectations) {
    updatedCase.expectations = sessionContext.expectations;
  }
  if (sessionContext.currentState) {
    updatedCase.currentState = sessionContext.currentState;
  }
  if (sessionContext.agendaItems) {
    updatedCase.agendaItems = sessionContext.agendaItems;
  }

  return {
    ...sessionContext,
    caseDataV3: updatedCase,
  };
}

export function listThoughtReviewsFromCase(sessionContext: SessionContext): CbtThoughtReviewV3[] {
  return getNormalizedCaseDataV3(sessionContext).reviews;
}

export function listAdaptiveThoughtsFromCase(sessionContext: SessionContext): CbtAdaptiveThoughtV3[] {
  return getNormalizedCaseDataV3(sessionContext).adaptiveThoughts;
}

export function listDownwardArrowsFromCase(sessionContext: SessionContext): CbtDownwardArrowV3[] {
  return getNormalizedCaseDataV3(sessionContext).downwardArrows;
}

export function listBeliefsFromCase(sessionContext: SessionContext): CbtBeliefV3[] {
  return getNormalizedCaseDataV3(sessionContext).beliefs;
}

export function listBeliefReviewsFromCase(sessionContext: SessionContext): CbtBeliefReviewV3[] {
  return getNormalizedCaseDataV3(sessionContext).beliefReviews;
}

export function listAdaptiveBeliefsFromCase(sessionContext: SessionContext): CbtAdaptiveBeliefV3[] {
  return getNormalizedCaseDataV3(sessionContext).adaptiveBeliefs;
}

export function listBehavioralExperimentsFromCase(sessionContext: SessionContext) {
  return getNormalizedCaseDataV3(sessionContext).behavioralExperiments;
}

export function writeCognitiveEvaluationDataToCase(
  sessionContext: SessionContext,
  reviews: CbtThoughtReviewV3[],
  adaptiveThoughts: CbtAdaptiveThoughtV3[],
): SessionContext {
  const baseCase = createBaseCaseV3(sessionContext);
  const sessionId = getPrimarySessionId(baseCase);
  const nextReviews = reviews.map((review) => {
    const adaptiveThought = adaptiveThoughts.find((item) => item.id === review.adaptiveThoughtId);
    return withReviewOutcome(review, adaptiveThought?.belief0to100);
  });
  const nextMetrics = buildCaseMetrics(
    sessionId,
    nextReviews,
    adaptiveThoughts,
    baseCase.beliefs,
    baseCase.beliefReviews,
    baseCase.adaptiveBeliefs,
  );

  return {
    ...sessionContext,
    caseDataV3: {
      ...baseCase,
      reviews: nextReviews,
      adaptiveThoughts,
      metrics: nextMetrics,
    },
  };
}

export function writeBeliefWorkDataToCase(
  sessionContext: SessionContext,
  downwardArrows: CbtDownwardArrowV3[],
  beliefs: CbtBeliefV3[],
  beliefReviews: CbtBeliefReviewV3[],
  adaptiveBeliefs: CbtAdaptiveBeliefV3[],
  behavioralExperiments = sessionContext.caseDataV3.behavioralExperiments,
): SessionContext {
  const baseCase = createBaseCaseV3(sessionContext);
  const sessionId = getPrimarySessionId(baseCase);
  const nextMetrics = buildCaseMetrics(
    sessionId,
    baseCase.reviews,
    baseCase.adaptiveThoughts,
    beliefs,
    beliefReviews,
    adaptiveBeliefs,
  );

  return {
    ...sessionContext,
    caseDataV3: {
      ...baseCase,
      downwardArrows,
      beliefs,
      beliefReviews,
      adaptiveBeliefs,
      metrics: nextMetrics,
      behavioralExperiments,
    },
  };
}

export function getThoughtRecordThoughtRefs(sessionContext: SessionContext) {
  const thoughts = getNormalizedCaseDataV3(sessionContext).thoughtRecords[0]?.thoughts;
  if (thoughts && thoughts.length > 0) {
    return thoughts.map((thought) => ({ id: thought.id, text: thought.text }));
  }

  return getThoughtRecordFromCase(sessionContext).thoughts.map((thought, index) => ({
    id: `AT${index + 1}`,
    text: thought,
  }));
}

export function getThoughtReviewFromCase(sessionContext: SessionContext, thoughtId: string) {
  return listThoughtReviewsFromCase(sessionContext).find((item) => item.thoughtId === thoughtId);
}

export function getAdaptiveThoughtFromCase(sessionContext: SessionContext, thoughtId: string) {
  return listAdaptiveThoughtsFromCase(sessionContext).find((item) => item.thoughtId === thoughtId);
}

export function getDownwardArrowFromCase(sessionContext: SessionContext, sourceThoughtId: string) {
  return listDownwardArrowsFromCase(sessionContext).find((item) => item.sourceThoughtId === sourceThoughtId);
}

export function getBeliefFromCase(sessionContext: SessionContext, beliefId: string) {
  return listBeliefsFromCase(sessionContext).find((item) => item.id === beliefId);
}

export function getBeliefForThoughtFromCase(sessionContext: SessionContext, sourceThoughtId: string) {
  return listBeliefsFromCase(sessionContext).find((item) => item.sourceThoughtId === sourceThoughtId);
}

export function getBeliefReviewFromCase(sessionContext: SessionContext, beliefId: string) {
  return listBeliefReviewsFromCase(sessionContext).find((item) => item.beliefId === beliefId);
}

export function getAdaptiveBeliefFromCase(sessionContext: SessionContext, sourceBeliefId: string) {
  return listAdaptiveBeliefsFromCase(sessionContext).find((item) => item.sourceBeliefId === sourceBeliefId);
}

export function upsertDownwardArrowInCase(
  sessionContext: SessionContext,
  updater: (current: CbtDownwardArrowV3 | undefined) => CbtDownwardArrowV3,
): SessionContext {
  const sourceThoughtId = sessionContext.runtime.beliefWork.selectedThoughtId;
  if (!sourceThoughtId) {
    return sessionContext;
  }

  const current = getDownwardArrowFromCase(sessionContext, sourceThoughtId);
  const next = updater(current);
  const downwardArrows = listDownwardArrowsFromCase(sessionContext);
  const existingIndex = downwardArrows.findIndex((item) => item.sourceThoughtId === sourceThoughtId);
  const nextDownwardArrows = existingIndex >= 0
    ? downwardArrows.map((item, index) => index === existingIndex ? next : item)
    : [...downwardArrows, next];

  return writeBeliefWorkDataToCase(
    sessionContext,
    nextDownwardArrows,
    listBeliefsFromCase(sessionContext),
    listBeliefReviewsFromCase(sessionContext),
    listAdaptiveBeliefsFromCase(sessionContext),
  );
}

export function upsertBeliefInCase(
  sessionContext: SessionContext,
  updater: (current: CbtBeliefV3 | undefined) => CbtBeliefV3,
): SessionContext {
  const sourceThoughtId = sessionContext.runtime.beliefWork.selectedThoughtId;
  if (!sourceThoughtId) {
    return sessionContext;
  }

  const current = getBeliefForThoughtFromCase(sessionContext, sourceThoughtId);
  const next = updater(current);
  const beliefs = listBeliefsFromCase(sessionContext);
  const existingIndex = beliefs.findIndex((item) => item.id === next.id);
  const nextBeliefs = existingIndex >= 0
    ? beliefs.map((item, index) => index === existingIndex ? next : item)
    : [...beliefs, next];
  const downwardArrows = listDownwardArrowsFromCase(sessionContext).map((item) =>
    item.sourceThoughtId === sourceThoughtId ? { ...item, resultBeliefId: next.id } : item,
  );

  return writeBeliefWorkDataToCase(
    sessionContext,
    downwardArrows,
    nextBeliefs,
    listBeliefReviewsFromCase(sessionContext),
    listAdaptiveBeliefsFromCase(sessionContext),
  );
}

export function upsertBeliefReviewInCase(
  sessionContext: SessionContext,
  updater: (current: CbtBeliefReviewV3 | undefined, beliefId: string) => CbtBeliefReviewV3,
): SessionContext {
  const selectedThoughtId = sessionContext.runtime.beliefWork.selectedThoughtId;
  const beliefId = sessionContext.runtime.beliefWork.selectedBeliefId
    ?? (selectedThoughtId ? getBeliefForThoughtFromCase(sessionContext, selectedThoughtId)?.id : undefined);
  if (!beliefId) {
    return sessionContext;
  }

  const current = getBeliefReviewFromCase(sessionContext, beliefId);
  const next = updater(current, beliefId);
  const reviews = listBeliefReviewsFromCase(sessionContext);
  const existingIndex = reviews.findIndex((item) => item.beliefId === beliefId);
  const nextReviews = existingIndex >= 0
    ? reviews.map((item, index) => index === existingIndex ? next : item)
    : [...reviews, next];

  return writeBeliefWorkDataToCase(
    sessionContext,
    listDownwardArrowsFromCase(sessionContext),
    listBeliefsFromCase(sessionContext),
    nextReviews,
    listAdaptiveBeliefsFromCase(sessionContext),
  );
}

export function upsertAdaptiveBeliefInCase(
  sessionContext: SessionContext,
  updater: (current: CbtAdaptiveBeliefV3 | undefined, sourceBeliefId: string) => CbtAdaptiveBeliefV3,
): SessionContext {
  const selectedThoughtId = sessionContext.runtime.beliefWork.selectedThoughtId;
  const sourceBeliefId = sessionContext.runtime.beliefWork.selectedBeliefId
    ?? (selectedThoughtId ? getBeliefForThoughtFromCase(sessionContext, selectedThoughtId)?.id : undefined);
  if (!sourceBeliefId) {
    return sessionContext;
  }

  const current = getAdaptiveBeliefFromCase(sessionContext, sourceBeliefId);
  const next = updater(current, sourceBeliefId);
  const adaptiveBeliefs = listAdaptiveBeliefsFromCase(sessionContext);
  const existingIndex = adaptiveBeliefs.findIndex((item) => item.sourceBeliefId === sourceBeliefId);
  const nextAdaptiveBeliefs = existingIndex >= 0
    ? adaptiveBeliefs.map((item, index) => index === existingIndex ? next : item)
    : [...adaptiveBeliefs, next];
  const nextReviews = listBeliefReviewsFromCase(sessionContext).map((item) =>
    item.beliefId === sourceBeliefId ? { ...item, newBeliefId: next.id } : item,
  );

  return writeBeliefWorkDataToCase(
    sessionContext,
    listDownwardArrowsFromCase(sessionContext),
    listBeliefsFromCase(sessionContext),
    nextReviews,
    nextAdaptiveBeliefs,
  );
}

export function upsertBeliefHomeworkInCase(
  sessionContext: SessionContext,
  homeworkText: string,
  sourceActionText?: string,
): SessionContext {
  const selectedThoughtId = sessionContext.runtime.beliefWork.selectedThoughtId;
  const selectedBeliefId = sessionContext.runtime.beliefWork.selectedBeliefId
    ?? (selectedThoughtId ? getBeliefForThoughtFromCase(sessionContext, selectedThoughtId)?.id : undefined);
  const adaptiveBeliefId = selectedBeliefId
    ? getAdaptiveBeliefFromCase(sessionContext, selectedBeliefId)?.id
    : undefined;
  const sessionId = sessionContext.caseDataV3.sessions[0]?.id ?? "S1";

  if (!selectedBeliefId || !homeworkText.trim()) {
    return sessionContext;
  }

  const current = listBehavioralExperimentsFromCase(sessionContext);
  const existingIndex = current.findIndex((item) => item.beliefId === selectedBeliefId && item.kind === "observation");
  const nextItem = {
    id: existingIndex >= 0 ? current[existingIndex].id : `BE${current.length + 1}`,
    sessionId,
    thoughtId: selectedThoughtId,
    beliefId: selectedBeliefId,
    adaptiveBeliefId,
    kind: "observation" as const,
    action: homeworkText.trim(),
    sourceActionText,
  };
  const nextExperiments = existingIndex >= 0
    ? current.map((item, index) => index === existingIndex ? nextItem : item)
    : [...current, nextItem];

  return writeBeliefWorkDataToCase(
    sessionContext,
    listDownwardArrowsFromCase(sessionContext),
    listBeliefsFromCase(sessionContext),
    listBeliefReviewsFromCase(sessionContext),
    listAdaptiveBeliefsFromCase(sessionContext),
    nextExperiments,
  );
}

export function getSelectedThoughtIdFromCase(sessionContext: SessionContext) {
  return sessionContext.runtime.cognitiveEvaluation.selectedThoughtId;
}

export function getCompletedThoughtIdsFromCase(sessionContext: SessionContext) {
  return sessionContext.runtime.cognitiveEvaluation.completedThoughtIds;
}

export function syncCognitiveEvaluationRuntimeState(
  sessionContext: SessionContext,
  runtime: { selectedThoughtId?: string; completedThoughtIds: string[] },
): SessionContext {
  return {
    ...sessionContext,
    runtime: {
      ...sessionContext.runtime,
      cognitiveEvaluation: {
        selectedThoughtId: runtime.selectedThoughtId,
        completedThoughtIds: runtime.completedThoughtIds,
      },
    },
  };
}

export function getSelectedBeliefThoughtIdFromCase(sessionContext: SessionContext) {
  return sessionContext.runtime.beliefWork.selectedThoughtId;
}

export function getSelectedBeliefIdFromCase(sessionContext: SessionContext) {
  return sessionContext.runtime.beliefWork.selectedBeliefId;
}

export function getCompletedBeliefIdsFromCase(sessionContext: SessionContext) {
  return sessionContext.runtime.beliefWork.completedBeliefIds;
}

export function isBeliefTypeConfirmedFromCase(sessionContext: SessionContext) {
  return sessionContext.runtime.beliefWork.beliefTypeConfirmed ?? false;
}

export function getBeliefTypeAttemptCountFromCase(sessionContext: SessionContext) {
  return sessionContext.runtime.beliefWork.beliefTypeAttemptCount ?? 0;
}

export function getBeliefTextAttemptCountFromCase(sessionContext: SessionContext) {
  return sessionContext.runtime.beliefWork.beliefTextAttemptCount ?? 0;
}

export function getDownwardArrowAttemptCountFromCase(sessionContext: SessionContext) {
  return sessionContext.runtime.beliefWork.downwardArrowAttemptCount ?? 0;
}

export function getBeliefConfidenceBeforeAttemptCountFromCase(sessionContext: SessionContext) {
  return sessionContext.runtime.beliefWork.beliefConfidenceBeforeAttemptCount ?? 0;
}

export function getBeliefConfidenceAfterAttemptCountFromCase(sessionContext: SessionContext) {
  return sessionContext.runtime.beliefWork.beliefConfidenceAfterAttemptCount ?? 0;
}

export function getBeliefEvidenceForAttemptCountFromCase(sessionContext: SessionContext) {
  return sessionContext.runtime.beliefWork.beliefEvidenceForAttemptCount ?? 0;
}

export function getBeliefEvidenceAgainstAttemptCountFromCase(sessionContext: SessionContext) {
  return sessionContext.runtime.beliefWork.beliefEvidenceAgainstAttemptCount ?? 0;
}

export function getBeliefAlternativesAttemptCountFromCase(sessionContext: SessionContext) {
  return sessionContext.runtime.beliefWork.beliefAlternativesAttemptCount ?? 0;
}

export function getBeliefAdvantagesAttemptCountFromCase(sessionContext: SessionContext) {
  return sessionContext.runtime.beliefWork.beliefAdvantagesAttemptCount ?? 0;
}

export function getBeliefDisadvantagesAttemptCountFromCase(sessionContext: SessionContext) {
  return sessionContext.runtime.beliefWork.beliefDisadvantagesAttemptCount ?? 0;
}

export function syncBeliefWorkRuntimeState(
  sessionContext: SessionContext,
  runtime: BeliefWorkRuntimeState,
): SessionContext {
  return {
    ...sessionContext,
    runtime: {
      ...sessionContext.runtime,
      beliefWork: {
        selectedThoughtId: runtime.selectedThoughtId,
        selectedBeliefId: runtime.selectedBeliefId,
        downwardArrowAttemptCount: runtime.downwardArrowAttemptCount ?? 0,
        beliefTypeConfirmed: runtime.beliefTypeConfirmed ?? false,
        beliefTextAttemptCount: runtime.beliefTextAttemptCount ?? 0,
        beliefTypeAttemptCount: runtime.beliefTypeAttemptCount ?? 0,
        beliefConfidenceBeforeAttemptCount: runtime.beliefConfidenceBeforeAttemptCount ?? 0,
        beliefConfidenceAfterAttemptCount: runtime.beliefConfidenceAfterAttemptCount ?? 0,
        beliefEvidenceForAttemptCount: runtime.beliefEvidenceForAttemptCount ?? 0,
        beliefEvidenceAgainstAttemptCount: runtime.beliefEvidenceAgainstAttemptCount ?? 0,
        beliefAlternativesAttemptCount: runtime.beliefAlternativesAttemptCount ?? 0,
        beliefAdvantagesAttemptCount: runtime.beliefAdvantagesAttemptCount ?? 0,
        beliefDisadvantagesAttemptCount: runtime.beliefDisadvantagesAttemptCount ?? 0,
        completedBeliefIds: runtime.completedBeliefIds,
      },
    },
  };
}
