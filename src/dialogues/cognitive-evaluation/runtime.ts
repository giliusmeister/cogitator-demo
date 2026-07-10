import type { SessionContext } from "../../cbt/sessionContext";
import {
  deriveCaseDuplicationReadModel,
  getAdaptiveThoughtFromCase,
  getCompletedThoughtIdsFromCase,
  getSelectedThoughtIdFromCase,
  getThoughtRecordThoughtRefs,
  getThoughtReviewFromCase,
  updateThoughtRecordInCase,
  listAdaptiveThoughtsFromCase,
  listThoughtReviewsFromCase,
  syncCognitiveEvaluationRuntimeState,
  syncCaseV3FromSessionContext,
  writeCognitiveEvaluationDataToCase,
} from "../../cbt/caseModelV3Runtime";
import type {
  CbtAdaptiveThoughtV3,
  CbtEmotionShiftV3,
  CbtThoughtReviewV3,
  ThoughtUsefulness,
} from "../../cbt/caseModelV3";
import type { SessionStage } from "../../cbt/stages";
import { sanitizeAutomaticThoughtCandidate, sanitizeAutomaticThoughts } from "../../utils/thoughtSanitizer";

interface ThoughtRef {
  id: string;
  text: string;
}

function normalizeSentence(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

function normalizeText(value: string | undefined) {
  return (value ?? "").trim().toLowerCase();
}

function usesTenPointScale(text: string | undefined) {
  if (!text) {
    return false;
  }

  const lower = text.toLowerCase();
  return ["/10", "из 10", "0 до 10", "от 0 до 10", "out of 10", "0 to 10", "from 0 to 10"].some((marker) => lower.includes(marker));
}

function normalizeScoreToHundred(score: number, message: string, previousPrompt?: string) {
  if (score > 10) {
    return score;
  }

  if (usesTenPointScale(message) || usesTenPointScale(previousPrompt)) {
    return score * 10;
  }

  return score;
}

function extractScore(message: string, previousPrompt?: string): number | undefined {
  const match = message.match(/\b(100|[1-9]?\d)\b/);
  if (!match) {
    return undefined;
  }

  const score = Number(match[1]);
  if (!Number.isFinite(score) || score < 0 || score > 100) {
    return undefined;
  }

  return normalizeScoreToHundred(score, message, previousPrompt);
}

function splitIntoItems(message: string) {
  return message
    .split(/\r?\n|[;•]/u)
    .map((item) => normalizeSentence(item))
    .filter(Boolean);
}

function uniqueStrings(values: string[]) {
  return Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)));
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function getCognitiveEvaluationThoughtRefs(sessionContext: SessionContext): ThoughtRef[] {
  return getThoughtRecordThoughtRefs(sessionContext);
}

function findThoughtById(sessionContext: SessionContext, thoughtId: string | undefined) {
  if (!thoughtId) {
    return undefined;
  }

  return getCognitiveEvaluationThoughtRefs(sessionContext).find((thought) => thought.id === thoughtId);
}

export function getEffectiveSelectedThoughtId(sessionContext: SessionContext) {
  return getSelectedThoughtIdFromCase(sessionContext);
}

export function getEffectiveSelectedThoughtText(sessionContext: SessionContext) {
  return findThoughtById(sessionContext, getEffectiveSelectedThoughtId(sessionContext))?.text;
}

function getCompletedThoughtIds(sessionContext: SessionContext) {
  return uniqueStrings(getCompletedThoughtIdsFromCase(sessionContext) ?? []);
}

function parseEmotionUpdates(
  message: string,
  sourceEmotions: Array<{ name: string; intensity0to100?: number }>,
  previousPrompt?: string,
): CbtEmotionShiftV3[] {
  const updates: CbtEmotionShiftV3[] = [];

  for (const emotion of sourceEmotions) {
    const escaped = escapeRegExp(emotion.name);
    const forwardPattern = new RegExp(`${escaped}[^\\d]{0,16}(100|[1-9]?\\d)(?:\\s*(?:\\/|РёР·)\\s*100)?`, "iu");
    const backwardPattern = new RegExp(`(100|[1-9]?\\d)(?:\\s*(?:\\/|РёР·)\\s*100)?[^\\p{L}\\p{N}]{0,8}${escaped}`, "iu");
    const match = message.match(forwardPattern) ?? message.match(backwardPattern);
    if (!match) {
      continue;
    }

    const score = normalizeScoreToHundred(Number(match[1]), message, previousPrompt);
    updates.push({ emotion: emotion.name, before0to100: emotion.intensity0to100, after0to100: score });
  }

  if (updates.length > 0) {
    return updates;
  }

  const fallbackScore = extractScore(message, previousPrompt);
  if (fallbackScore === undefined || sourceEmotions.length !== 1) {
    return [];
  }

  return [{
    emotion: sourceEmotions[0].name,
    before0to100: sourceEmotions[0].intensity0to100,
    after0to100: fallbackScore,
  }];
}

function pickThoughtFromMessage(message: string, thoughts: ThoughtRef[]) {
  const normalized = normalizeSentence(message).toLowerCase();
  const directMatch = thoughts.find((thought) => normalized.includes(thought.text.toLowerCase()));
  if (directMatch) {
    return directMatch;
  }

  const numberMatch = normalized.match(/\b([1-9])\b/);
  if (numberMatch) {
    const index = Number(numberMatch[1]) - 1;
    if (thoughts[index]) {
      return thoughts[index];
    }
  }

  const inferredText = normalizeSentence(message);
  return thoughts.find((thought) => normalizeText(thought.text) === normalizeText(inferredText));
}

function parseUsefulness(message: string): ThoughtUsefulness | undefined {
  const lower = message.toLowerCase();
  if ([
    "не помогает и не мешает",
    "не мешает и не помогает",
    "нейтрально",
    "никак не влияет",
    "не влияет",
    "констатация факта",
    "просто факт",
    "just a fact",
    "neutral",
    "does not affect",
    "doesn't affect",
    "neither helps nor hinders",
  ].some((marker) => lower.includes(marker))) {
    return "neutral";
  }
  if (["мешает", "не помогает", "ухудшает", "gets in the way", "hinders", "doesn't help"].some((marker) => lower.includes(marker))) {
    return "hinders";
  }
  if (["частично", "и помогает и мешает", "mixed", "partly", "sometimes helps"].some((marker) => lower.includes(marker))) {
    return "mixed";
  }
  if (["помогает", "полезна", "helps", "useful"].some((marker) => lower.includes(marker))) {
    return "helps";
  }
  return undefined;
}

function looksLikeActionPlan(message: string) {
  const lower = normalizeText(message);
  const actionMarkers = [
    "нужно ",
    "надо ",
    "следует ",
    "стоит ",
    "я должен",
    "я должна",
    "буду ",
    "мне нужно",
    "необходимо",
    "to do",
    "i need to",
    "i should",
    "i will",
    "need to",
    "should ",
  ];
  const thoughtMarkers = [
    "это не значит",
    "это не доказывает",
    "возможно",
    "может быть",
    "скорее",
    "не обязательно",
    "я могу",
    "this does not mean",
    "this does not prove",
    "maybe",
    "perhaps",
    "it may be",
    "rather",
    "not necessarily",
  ];

  const hasActionMarker = actionMarkers.some((marker) => lower.includes(marker));
  const hasThoughtMarker = thoughtMarkers.some((marker) => lower.includes(marker));

  return hasActionMarker && !hasThoughtMarker;
}

function extractBeforeActionMarker(message: string) {
  const lower = normalizeText(message);
  const actionMarkers = [
    " мне нужно",
    " нужно ",
    " надо ",
    " следует ",
    " стоит ",
    " я должен",
    " я должна",
    " буду ",
    " необходимо",
    " i need to",
    " need to",
    " i should",
    " should ",
    " i will",
  ];

  const markerPositions = actionMarkers
    .map((marker) => lower.indexOf(marker))
    .filter((position) => position > 0);

  if (markerPositions.length === 0) {
    return undefined;
  }

  const splitAt = Math.min(...markerPositions);
  const candidate = normalizeSentence(
    message
      .slice(0, splitAt)
      .replace(/[,\s]+$/u, "")
      .replace(/(?:,\s*)?(?:а\s+)?(?:дальше|потом|при этом)$/iu, "")
      .replace(/[,\s]+$/u, ""),
  );

  return candidate || undefined;
}

function splitAdaptiveThoughtCandidates(message: string) {
  return message
    .split(/\r?\n|[;]+|(?:,\s+и\s+)?(?:а\s+)?(?:дальше|потом|при этом)\s+/iu)
    .map((item) => normalizeSentence(item))
    .filter(Boolean);
}

function parseAdaptiveThoughtText(message: string) {
  const normalized = normalizeSentence(message);
  if (!normalized) {
    return undefined;
  }

  const trimmedBeforeAction = extractBeforeActionMarker(normalized);
  if (trimmedBeforeAction && !looksLikeActionPlan(trimmedBeforeAction)) {
    return trimmedBeforeAction;
  }

  if (!looksLikeActionPlan(normalized)) {
    return normalized;
  }

  const candidates = splitAdaptiveThoughtCandidates(normalized);
  const thoughtLikeCandidate = candidates.find((candidate) => !looksLikeActionPlan(candidate));

  if (thoughtLikeCandidate) {
    return thoughtLikeCandidate;
  }

  const sentenceLikeCandidates = normalized
    .split(/[.!?]+/u)
    .map((item) => normalizeSentence(item))
    .filter(Boolean);
  const sentenceThoughtCandidate = sentenceLikeCandidates.find((candidate) => !looksLikeActionPlan(candidate));

  if (sentenceThoughtCandidate) {
    return sentenceThoughtCandidate;
  }

  if (looksLikeActionPlan(normalized)) {
    return undefined;
  }

  return normalized;
}

export function getSelectedThoughtReview(sessionContext: SessionContext): CbtThoughtReviewV3 | undefined {
  const thoughtId = getEffectiveSelectedThoughtId(sessionContext);
  if (!thoughtId) {
    return undefined;
  }

  return getThoughtReviewFromCase(sessionContext, thoughtId);
}

export function getSelectedAdaptiveThought(sessionContext: SessionContext): CbtAdaptiveThoughtV3 | undefined {
  const thoughtId = getEffectiveSelectedThoughtId(sessionContext);
  if (!thoughtId) {
    return undefined;
  }

  return getAdaptiveThoughtFromCase(sessionContext, thoughtId);
}

function upsertReview(
  sessionContext: SessionContext,
  updater: (review: CbtThoughtReviewV3) => CbtThoughtReviewV3,
): SessionContext {
  const thoughtId = getEffectiveSelectedThoughtId(sessionContext);
  if (!thoughtId) {
    return sessionContext;
  }

  const reviews = listThoughtReviewsFromCase(sessionContext);
  const current = getSelectedThoughtReview(sessionContext) ?? {
    id: `RV${reviews.length + 1}`,
    sessionId: sessionContext.caseDataV3.sessions[0]?.id ?? "S1",
    thoughtId,
    evidenceFor: [],
    evidenceAgainst: [],
    alternativeExplanations: [],
    emotionShift: [],
    outcome: {
      changed: false,
    },
  };
  const next = updater(current);
  const existingIndex = reviews.findIndex((review) => review.thoughtId === thoughtId);
  const nextReviews = existingIndex >= 0
    ? reviews.map((review, index) => index === existingIndex ? next : review)
    : [...reviews, next];
  const adaptiveThoughts = listAdaptiveThoughtsFromCase(sessionContext);

  return writeCognitiveEvaluationDataToCase(sessionContext, nextReviews, adaptiveThoughts);
}

function upsertAdaptiveThought(
  sessionContext: SessionContext,
  updater: (thought: CbtAdaptiveThoughtV3) => CbtAdaptiveThoughtV3,
): SessionContext {
  const thoughtId = getEffectiveSelectedThoughtId(sessionContext);
  if (!thoughtId) {
    return sessionContext;
  }

  const current = getSelectedAdaptiveThought(sessionContext) ?? {
    id: `AD${thoughtId.replace(/^AT/i, "") || "1"}`,
    sessionId: sessionContext.caseDataV3.sessions[0]?.id ?? "S1",
    thoughtId,
    text: "",
  };
  const next = updater(current);
  const adaptiveThoughts = listAdaptiveThoughtsFromCase(sessionContext);
  const existingIndex = adaptiveThoughts.findIndex((thought) => thought.thoughtId === thoughtId);
  const nextAdaptiveThoughts = existingIndex >= 0
    ? adaptiveThoughts.map((thought, index) => index === existingIndex ? next : thought)
    : [...adaptiveThoughts, next];
  const nextReviews = listThoughtReviewsFromCase(sessionContext).map((review) =>
    review.thoughtId === thoughtId ? { ...review, adaptiveThoughtId: next.id } : review,
  );

  return writeCognitiveEvaluationDataToCase(sessionContext, nextReviews, nextAdaptiveThoughts);
}

function buildRemainingThoughts(sessionContext: SessionContext, completedThoughtIds: string[]) {
  return getCognitiveEvaluationThoughtRefs(sessionContext).filter((thought) => !completedThoughtIds.includes(thought.id));
}

export function hasMoreThoughtsToEvaluate(sessionContext: SessionContext) {
  const selectedThoughtId = getEffectiveSelectedThoughtId(sessionContext);
  if (!selectedThoughtId) {
    return false;
  }

  const completedThoughtIds = uniqueStrings([...getCompletedThoughtIds(sessionContext), selectedThoughtId]);
  return buildRemainingThoughts(sessionContext, completedThoughtIds).length > 0;
}

export function buildNextThoughtCycleContext(sessionContext: SessionContext) {
  const selectedThoughtId = getEffectiveSelectedThoughtId(sessionContext);
  if (!selectedThoughtId) {
    return sessionContext;
  }

  const completedThoughtIds = uniqueStrings([...getCompletedThoughtIds(sessionContext), selectedThoughtId]);
  const remainingThoughts = buildRemainingThoughts(sessionContext, completedThoughtIds);
  const nextThought = remainingThoughts[0];

  return syncCognitiveEvaluationRuntimeState({
    ...sessionContext,
    caseDataV3: {
      ...sessionContext.caseDataV3,
      progress: {
        ...sessionContext.caseDataV3.progress,
        completedProtocols: Array.from(new Set([...sessionContext.caseDataV3.progress.completedProtocols, "ThoughtEvaluation"])),
      },
    },
  }, {
    selectedThoughtId: nextThought?.id,
    completedThoughtIds,
  });
}

export function prepareCognitiveEvaluationContext(
  sessionContext: SessionContext,
  options?: { resetSelectedThought?: boolean },
) {
  const { recentEpisode } = deriveCaseDuplicationReadModel(sessionContext);
  const emotionNames = [
    ...recentEpisode.emotions.map((item) => item.name),
    ...sessionContext.currentState.mainEmotions,
  ];
  const sanitizedThoughtTexts = sanitizeAutomaticThoughts(recentEpisode.thoughts, emotionNames);
  const existingThoughtRefs = getCognitiveEvaluationThoughtRefs(sessionContext);
  const thoughtRefs = sanitizedThoughtTexts.map((text, index) => ({
    id: existingThoughtRefs[index]?.id ?? `AT${index + 1}`,
    text,
  }));
  const completedThoughtIds = getCompletedThoughtIds(sessionContext);
  const remainingThoughts = thoughtRefs.filter((thought) => !completedThoughtIds.includes(thought.id));
  const candidateThoughtText = sanitizeAutomaticThoughtCandidate(
    getEffectiveSelectedThoughtText(sessionContext) ?? remainingThoughts[0]?.text ?? thoughtRefs[0]?.text ?? "",
    emotionNames,
  );
  const selectedThought = thoughtRefs.find((thought) => normalizeText(thought.text) === normalizeText(candidateThoughtText))
    ?? remainingThoughts[0]
    ?? thoughtRefs[0];
  const startStage: SessionStage = selectedThought ? "BELIEF_BEFORE" : "THOUGHT_PICK";
  let nextSessionContext = updateThoughtRecordInCase(sessionContext, {
    thoughts: thoughtRefs.map((thought) => thought.text),
  });

  if (options?.resetSelectedThought && selectedThought) {
    nextSessionContext = writeCognitiveEvaluationDataToCase(
      nextSessionContext,
      listThoughtReviewsFromCase(nextSessionContext).filter((review) => review.thoughtId !== selectedThought.id),
      listAdaptiveThoughtsFromCase(nextSessionContext).filter((thought) => thought.thoughtId !== selectedThought.id),
    );
  }

  return syncCognitiveEvaluationRuntimeState(syncCaseV3FromSessionContext({
    ...nextSessionContext,
    meta: {
      ...nextSessionContext.meta,
      stage: startStage,
      completedStages: [],
    },
  }), {
    selectedThoughtId: selectedThought?.id,
    completedThoughtIds,
  });
}

export function extractLocalCognitiveEvaluationPatch(
  sessionContext: SessionContext,
  message: string,
  previousPrompt?: string,
): Partial<SessionContext> {
  const stage = sessionContext.meta.stage;
  const thoughtRefs = getCognitiveEvaluationThoughtRefs(sessionContext);

  if (stage === "THOUGHT_PICK") {
    const selectedThought = pickThoughtFromMessage(message, thoughtRefs);
    return syncCognitiveEvaluationRuntimeState(sessionContext, {
      selectedThoughtId: selectedThought?.id,
      completedThoughtIds: getCompletedThoughtIds(sessionContext),
    });
  }

  if (stage === "BELIEF_BEFORE") {
    return upsertReview(sessionContext, (review) => ({ ...review, beliefOriginalBefore: extractScore(message, previousPrompt) }));
  }

  if (stage === "EVIDENCE_FOR") {
    return upsertReview(sessionContext, (review) => ({ ...review, evidenceFor: uniqueStrings(splitIntoItems(message)) }));
  }

  if (stage === "EVIDENCE_AGAINST") {
    return upsertReview(sessionContext, (review) => ({ ...review, evidenceAgainst: uniqueStrings(splitIntoItems(message)) }));
  }

  if (stage === "ALTERNATIVE_EXPLANATIONS") {
    return upsertReview(sessionContext, (review) => ({ ...review, alternativeExplanations: uniqueStrings(splitIntoItems(message)) }));
  }

  if (stage === "DISTANCING") {
    return upsertReview(sessionContext, (review) => ({ ...review, distancingAnswer: normalizeSentence(message) }));
  }

  if (stage === "USEFULNESS_CHECK") {
    return upsertReview(sessionContext, (review) => ({ ...review, usefulness: parseUsefulness(message) }));
  }

  if (stage === "ADAPTIVE_THOUGHT") {
    return upsertAdaptiveThought(sessionContext, (thought) => {
      const normalizedMessage = normalizeSentence(message);
      const text = parseAdaptiveThoughtText(message);
      return {
        ...thought,
        text: text ?? "",
        sourceText: text && text !== normalizedMessage ? normalizedMessage : undefined,
      };
    });
  }

  if (stage === "BELIEF_ADAPTIVE") {
    return upsertAdaptiveThought(sessionContext, (thought) => ({
      ...thought,
      sourceText: thought.sourceText,
      belief0to100: extractScore(message, previousPrompt),
    }));
  }

  if (stage === "BELIEF_AFTER") {
    return upsertReview(sessionContext, (review) => ({ ...review, beliefOriginalAfter: extractScore(message, previousPrompt) }));
  }

  if (stage === "EMOTION_RECHECK") {
    const { recentEpisode } = deriveCaseDuplicationReadModel(sessionContext);
    return upsertReview(sessionContext, (review) => ({
      ...review,
      emotionShift: parseEmotionUpdates(message, recentEpisode.emotions, previousPrompt),
    }));
  }

  return {};
}

export function mergeCognitiveEvaluationContext(current: SessionContext, localPatched: SessionContext) {
  const reviews = listThoughtReviewsFromCase(localPatched);
  const adaptiveThoughts = listAdaptiveThoughtsFromCase(localPatched);
  const completedProtocols = new Set([
    ...current.caseDataV3.progress.completedProtocols,
    ...localPatched.caseDataV3.progress.completedProtocols,
  ]);

  if (reviews.length > 0) {
    completedProtocols.add("ThoughtEvaluation");
  }

  const mergedBase: SessionContext = {
    ...current,
    ...localPatched,
    caseDataV3: {
      ...current.caseDataV3,
      ...localPatched.caseDataV3,
      progress: {
        ...current.caseDataV3.progress,
        ...localPatched.caseDataV3.progress,
        completedProtocols: Array.from(completedProtocols),
      },
    },
  };

  return syncCognitiveEvaluationRuntimeState(
    writeCognitiveEvaluationDataToCase(mergedBase, reviews, adaptiveThoughts),
    {
      selectedThoughtId: getSelectedThoughtIdFromCase(localPatched) ?? getSelectedThoughtIdFromCase(current),
      completedThoughtIds: getCompletedThoughtIdsFromCase(localPatched) ?? getCompletedThoughtIdsFromCase(current),
    },
  );
}
