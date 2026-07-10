import type {
  CbtAdaptiveBeliefV3,
  CbtBeliefReviewV3,
  CbtBeliefTypeV3,
  CbtBeliefV3,
  CbtDownwardArrowV3,
} from "../../cbt/caseModelV3";
import type { SessionContext } from "../../cbt/sessionContext";
import {
  getAdaptiveBeliefFromCase,
  getBeliefAlternativesAttemptCountFromCase,
  getBeliefAdvantagesAttemptCountFromCase,
  getBeliefDisadvantagesAttemptCountFromCase,
  getBeliefEvidenceAgainstAttemptCountFromCase,
  getBeliefEvidenceForAttemptCountFromCase,
  getBeliefConfidenceAfterAttemptCountFromCase,
  getBeliefConfidenceBeforeAttemptCountFromCase,
  getDownwardArrowAttemptCountFromCase,
  getBeliefTextAttemptCountFromCase,
  getBeliefTypeAttemptCountFromCase,
  getBeliefForThoughtFromCase,
  getBeliefFromCase,
  getBeliefReviewFromCase,
  getCompletedBeliefIdsFromCase,
  isBeliefTypeConfirmedFromCase,
  getSelectedBeliefIdFromCase,
  getSelectedBeliefThoughtIdFromCase,
  getThoughtRecordThoughtRefs,
  listAdaptiveBeliefsFromCase,
  listBeliefReviewsFromCase,
  listBeliefsFromCase,
  listBehavioralExperimentsFromCase,
  listDownwardArrowsFromCase,
  syncBeliefWorkRuntimeState,
  syncCaseV3FromSessionContext,
  upsertAdaptiveBeliefInCase,
  upsertBeliefHomeworkInCase,
  upsertBeliefInCase,
  upsertBeliefReviewInCase,
  upsertDownwardArrowInCase,
  writeBeliefWorkDataToCase,
} from "../../cbt/caseModelV3Runtime";
import type { SessionStage } from "../../cbt/stages";

interface ThoughtRef {
  id: string;
  text: string;
}

const defaultDownwardArrowQuestions = [
  "Если это правда, что тогда?",
  "Что это означает?",
  "Что в этом самого плохого?",
  "Что это говорит о вас?",
];

function normalizeSentence(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

function normalizeText(value: string | undefined) {
  return (value ?? "").trim().toLowerCase();
}

function uniqueStrings(values: string[]) {
  return Array.from(new Set(values.map((value) => normalizeSentence(value)).filter(Boolean)));
}

function usesTenPointScale(text: string | undefined) {
  if (!text) {
    return false;
  }

  const lower = text.toLowerCase();
  return ["/10", "out of 10", "0 to 10", "from 0 to 10"].some((marker) => lower.includes(marker));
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

function parseBeliefType(message: string): CbtBeliefTypeV3 | undefined {
  const lower = message.toLowerCase();

  const coreMarkers = [
    "глуб",
    "глубин",
    "базов",
    "базис",
    "core",
    "deep",
    "deeper",
    "deep-rooted",
    "fundamental",
    "at the core",
    "root belief",
    "core schema",
  ];
  if (coreMarkers.some((marker) => lower.includes(marker))) {
    return "core";
  }

  const intermediateMarkers = [
    "промеж",
    "не глубин",
    "скорее правило",
    "это правило",
    "скорее установка",
    "скорее допущение",
    "условн",
    "правило",
    "установка",
    "допущени",
    "intermediate",
    "not core",
    "more surface",
    "surface-level",
    "surface level",
    "rule",
    "assumption",
    "if-then",
    "conditional",
  ];
  if (intermediateMarkers.some((marker) => lower.includes(marker))) {
    return "intermediate";
  }

  return undefined;
}

function isUnclearBeliefTextAnswer(message: string) {
  const lower = normalizeSentence(message).toLowerCase();
  if (!lower) {
    return true;
  }

  const uncertaintyMarkers = [
    "не знаю",
    "сложно сформулировать",
    "трудно сформулировать",
    "не могу сформулировать",
    "не понимаю",
    "что-то про",
    "что-то вроде",
    "как-то про",
    "something about",
    "something like",
    "hard to phrase",
    "hard to say",
    "not sure",
    "i don't know",
  ];

  return uncertaintyMarkers.some((marker) => lower.includes(marker));
}

function parseDownwardArrowSteps(message: string) {
  const lines = message
    .split(/\r?\n/u)
    .map((item) => normalizeSentence(item))
    .filter(Boolean);

  return lines.map((line, index) => {
    const questionMatch = line.match(/^(.+?\?)\s*(.+)$/u);
    if (questionMatch) {
      return {
        question: normalizeSentence(questionMatch[1]),
        answer: normalizeSentence(questionMatch[2]),
      };
    }

    return {
      question: defaultDownwardArrowQuestions[Math.min(index, defaultDownwardArrowQuestions.length - 1)] ?? "Что это означает?",
      answer: line,
    };
  });
}

function hasEnoughDownwardArrowDetail(message: string) {
  const lines = message
    .split(/\r?\n/u)
    .map((item) => normalizeSentence(item))
    .filter(Boolean);

  if (lines.length >= 2) {
    return true;
  }

  const normalized = normalizeSentence(message);
  return /\?/.test(normalized) && normalized.length > 20;
}

function isUnclearEvidenceAnswer(message: string) {
  const lower = normalizeSentence(message).toLowerCase();
  if (!lower) {
    return true;
  }

  const uncertaintyMarkers = [
    "не знаю",
    "сложно сказать",
    "трудно сказать",
    "разные случаи",
    "всякое бывало",
    "ну были случаи",
    "были разные ситуации",
    "как-то по-разному",
    "something like that",
    "various cases",
    "different situations",
    "hard to say",
    "not sure",
  ];

  if (uncertaintyMarkers.some((marker) => lower.includes(marker))) {
    return true;
  }

  return splitIntoItems(message).length === 1 && normalizeSentence(message).length < 35;
}

function isUnclearAlternativeAnswer(message: string) {
  const lower = normalizeSentence(message).toLowerCase();
  if (!lower) {
    return true;
  }

  const uncertaintyMarkers = [
    "не знаю",
    "сложно сказать",
    "пока не вижу",
    "не понимаю",
    "как-то иначе",
    "что-то другое",
    "ну можно по-разному",
    "something else",
    "not sure",
    "hard to say",
  ];

  if (uncertaintyMarkers.some((marker) => lower.includes(marker))) {
    return true;
  }

  return splitIntoItems(message).length === 1 && normalizeSentence(message).length < 45;
}

function isUnclearAdvantagesOrDisadvantagesAnswer(message: string) {
  const lower = normalizeSentence(message).toLowerCase();
  if (!lower) {
    return true;
  }

  const uncertaintyMarkers = [
    "не знаю",
    "сложно сказать",
    "трудно сказать",
    "как-то помогает",
    "ну помогает",
    "наверное помогает",
    "как-то мешает",
    "ну мешает",
    "наверное мешает",
    "не понимаю",
    "not sure",
    "hard to say",
    "it helps somehow",
    "it hinders somehow",
  ];

  if (uncertaintyMarkers.some((marker) => lower.includes(marker))) {
    return true;
  }

  return false;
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
  const beliefMarkers = [
    "это не значит",
    "это не доказывает",
    "возможно",
    "может быть",
    "скорее",
    "не обязательно",
    "я могу",
    "моя ценность",
    "я не обязан",
    "this does not mean",
    "this does not prove",
    "maybe",
    "perhaps",
    "it may be",
    "rather",
    "not necessarily",
    "my worth",
    "i do not have to",
  ];

  const hasActionMarker = actionMarkers.some((marker) => lower.includes(marker));
  const hasBeliefMarker = beliefMarkers.some((marker) => lower.includes(marker));

  return hasActionMarker && !hasBeliefMarker;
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

function splitAdaptiveBeliefCandidates(message: string) {
  return message
    .split(/\r?\n|[;]+|(?:,\s+и\s+)?(?:а\s+)?(?:дальше|потом|при этом)\s+/iu)
    .map((item) => normalizeSentence(item))
    .filter(Boolean);
}

function parseAdaptiveBeliefText(message: string) {
  const normalized = normalizeSentence(message);
  if (!normalized) {
    return undefined;
  }

  const trimmedBeforeAction = extractBeforeActionMarker(normalized);
  if (
    trimmedBeforeAction &&
    trimmedBeforeAction.length >= 12 &&
    !looksLikeActionPlan(trimmedBeforeAction)
  ) {
    return trimmedBeforeAction;
  }

  if (!looksLikeActionPlan(normalized)) {
    return normalized;
  }

  const candidates = splitAdaptiveBeliefCandidates(normalized);
  const beliefLikeCandidate = candidates.find((candidate) => !looksLikeActionPlan(candidate));

  if (beliefLikeCandidate) {
    return beliefLikeCandidate;
  }

  const sentenceLikeCandidates = normalized
    .split(/[.!?]+/u)
    .map((item) => normalizeSentence(item))
    .filter(Boolean);
  const sentenceBeliefCandidate = sentenceLikeCandidates.find((candidate) => !looksLikeActionPlan(candidate));

  if (sentenceBeliefCandidate) {
    return sentenceBeliefCandidate;
  }

  return undefined;
}

function looksLikeHomeworkAction(message: string) {
  const lower = normalizeText(message);
  const actionMarkers = [
    "замечать",
    "записывать",
    "повторять",
    "практиковать",
    "тренировать",
    "отмечать",
    "наблюдать",
    "сделать",
    "попробовать",
    "потренировать",
    "вести дневник",
    "дневник",
    "эксперимент",
    "observe",
    "notice",
    "write down",
    "repeat",
    "practice",
    "train",
    "keep a diary",
    "experiment",
    "try",
  ];

  return actionMarkers.some((marker) => lower.includes(marker));
}

function extractHomeworkActionText(message: string) {
  const normalized = normalizeSentence(message);
  if (!normalized) {
    return undefined;
  }

  if (looksLikeHomeworkAction(normalized)) {
    const lower = normalizeText(normalized);
    const markers = [
      "замечать",
      "записывать",
      "повторять",
      "практиковать",
      "тренировать",
      "отмечать",
      "наблюдать",
      "сделать",
      "попробовать",
      "потренировать",
      "вести дневник",
      "дневник",
      "эксперимент",
      "observe",
      "notice",
      "write down",
      "repeat",
      "practice",
      "train",
      "keep a diary",
      "experiment",
      "try",
    ];

    const positions = markers
      .map((marker) => lower.indexOf(marker))
      .filter((position) => position >= 0);

    if (positions.length > 0) {
      const startAt = Math.min(...positions);
      const candidate = normalizeSentence(normalized.slice(startAt));
      return candidate || undefined;
    }

    return normalized;
  }

  const parts = normalized
    .split(/\r?\n|[;]+|(?:,\s+и\s+)?(?:а\s+)?(?:дальше|потом|поэтому|при этом)\s+/iu)
    .map((item) => normalizeSentence(item))
    .filter(Boolean);
  const actionPart = parts.find((part) => looksLikeHomeworkAction(part));

  return actionPart || undefined;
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

export function getBeliefWorkThoughtRefs(sessionContext: SessionContext): ThoughtRef[] {
  return getThoughtRecordThoughtRefs(sessionContext);
}

export function getEffectiveSelectedBeliefThoughtId(sessionContext: SessionContext): string | undefined {
  const selectedThoughtId = getSelectedBeliefThoughtIdFromCase(sessionContext);
  if (selectedThoughtId) {
    return selectedThoughtId;
  }

  const selectedBeliefId = getSelectedBeliefIdFromCase(sessionContext);
  const belief = selectedBeliefId
    ? getBeliefFromCase(sessionContext, selectedBeliefId)
    : listBeliefsFromCase(sessionContext)[0];
  if (belief?.sourceThoughtId) {
    return belief.sourceThoughtId;
  }

  return getBeliefWorkThoughtRefs(sessionContext)[0]?.id;
}

export function getEffectiveSelectedBeliefThoughtText(sessionContext: SessionContext): string | undefined {
  const thoughtId = getEffectiveSelectedBeliefThoughtId(sessionContext);
  return getBeliefWorkThoughtRefs(sessionContext).find((thought) => thought.id === thoughtId)?.text;
}

export function getSelectedBelief(sessionContext: SessionContext): CbtBeliefV3 | undefined {
  const selectedBeliefId = getSelectedBeliefIdFromCase(sessionContext);
  if (selectedBeliefId) {
    return getBeliefFromCase(sessionContext, selectedBeliefId);
  }

  const selectedThoughtId = getEffectiveSelectedBeliefThoughtId(sessionContext);
  if (!selectedThoughtId) {
    return undefined;
  }

  return getBeliefForThoughtFromCase(sessionContext, selectedThoughtId);
}

export function isSelectedBeliefTypeConfirmed(sessionContext: SessionContext) {
  return isBeliefTypeConfirmedFromCase(sessionContext);
}

export function getBeliefTypeAttemptCount(sessionContext: SessionContext) {
  return getBeliefTypeAttemptCountFromCase(sessionContext);
}

export function getBeliefTextAttemptCount(sessionContext: SessionContext) {
  return getBeliefTextAttemptCountFromCase(sessionContext);
}

export function getDownwardArrowAttemptCount(sessionContext: SessionContext) {
  return getDownwardArrowAttemptCountFromCase(sessionContext);
}

export function getBeliefConfidenceBeforeAttemptCount(sessionContext: SessionContext) {
  return getBeliefConfidenceBeforeAttemptCountFromCase(sessionContext);
}

export function getBeliefConfidenceAfterAttemptCount(sessionContext: SessionContext) {
  return getBeliefConfidenceAfterAttemptCountFromCase(sessionContext);
}

export function getBeliefEvidenceForAttemptCount(sessionContext: SessionContext) {
  return getBeliefEvidenceForAttemptCountFromCase(sessionContext);
}

export function getBeliefEvidenceAgainstAttemptCount(sessionContext: SessionContext) {
  return getBeliefEvidenceAgainstAttemptCountFromCase(sessionContext);
}

export function getBeliefAlternativesAttemptCount(sessionContext: SessionContext) {
  return getBeliefAlternativesAttemptCountFromCase(sessionContext);
}

export function getBeliefAdvantagesAttemptCount(sessionContext: SessionContext) {
  return getBeliefAdvantagesAttemptCountFromCase(sessionContext);
}

export function getBeliefDisadvantagesAttemptCount(sessionContext: SessionContext) {
  return getBeliefDisadvantagesAttemptCountFromCase(sessionContext);
}

export function getSelectedBeliefReview(sessionContext: SessionContext): CbtBeliefReviewV3 | undefined {
  const beliefId = getSelectedBelief(sessionContext)?.id;
  if (!beliefId) {
    return undefined;
  }

  return getBeliefReviewFromCase(sessionContext, beliefId);
}

export function getSelectedAdaptiveBelief(sessionContext: SessionContext): CbtAdaptiveBeliefV3 | undefined {
  const beliefId = getSelectedBelief(sessionContext)?.id;
  if (!beliefId) {
    return undefined;
  }

  return getAdaptiveBeliefFromCase(sessionContext, beliefId);
}

export function getSelectedDownwardArrow(sessionContext: SessionContext): CbtDownwardArrowV3 | undefined {
  const thoughtId = getEffectiveSelectedBeliefThoughtId(sessionContext);
  if (!thoughtId) {
    return undefined;
  }

  return listDownwardArrowsFromCase(sessionContext).find((item) => item.sourceThoughtId === thoughtId);
}

export function getSelectedBeliefHomework(sessionContext: SessionContext) {
  const beliefId = getSelectedBelief(sessionContext)?.id;
  if (!beliefId) {
    return undefined;
  }

  return listBehavioralExperimentsFromCase(sessionContext).find((item) => item.beliefId === beliefId && item.kind === "observation");
}

export function prepareBeliefWorkContext(sessionContext: SessionContext) {
  const thoughtRefs = getBeliefWorkThoughtRefs(sessionContext);
  const existingBelief = getSelectedBelief(sessionContext)
    ?? listBeliefsFromCase(sessionContext)[0];
  const selectedThoughtId = existingBelief?.sourceThoughtId
    ?? getSelectedBeliefThoughtIdFromCase(sessionContext)
    ?? thoughtRefs[0]?.id;
  const selectedBeliefId = existingBelief?.id ?? getSelectedBeliefIdFromCase(sessionContext);
  const startStage: SessionStage = thoughtRefs.length > 1 ? "BELIEF_WORK_THOUGHT_PICK" : "DOWNWARD_ARROW";

  return syncBeliefWorkRuntimeState(syncCaseV3FromSessionContext({
    ...sessionContext,
    meta: {
      ...sessionContext.meta,
      stage: startStage,
      completedStages: [],
    },
  }), {
    selectedThoughtId,
    selectedBeliefId,
    downwardArrowAttemptCount: getDownwardArrowAttemptCountFromCase(sessionContext),
    beliefTypeConfirmed: existingBelief ? true : isBeliefTypeConfirmedFromCase(sessionContext),
    beliefTextAttemptCount: getBeliefTextAttemptCountFromCase(sessionContext),
    beliefTypeAttemptCount: getBeliefTypeAttemptCountFromCase(sessionContext),
    beliefConfidenceBeforeAttemptCount: getBeliefConfidenceBeforeAttemptCountFromCase(sessionContext),
    beliefConfidenceAfterAttemptCount: getBeliefConfidenceAfterAttemptCountFromCase(sessionContext),
    beliefEvidenceForAttemptCount: getBeliefEvidenceForAttemptCountFromCase(sessionContext),
    beliefEvidenceAgainstAttemptCount: getBeliefEvidenceAgainstAttemptCountFromCase(sessionContext),
    beliefAlternativesAttemptCount: getBeliefAlternativesAttemptCountFromCase(sessionContext),
    beliefAdvantagesAttemptCount: getBeliefAdvantagesAttemptCountFromCase(sessionContext),
    beliefDisadvantagesAttemptCount: getBeliefDisadvantagesAttemptCountFromCase(sessionContext),
    completedBeliefIds: getCompletedBeliefIdsFromCase(sessionContext) ?? [],
  });
}

export function pruneResolvedBeliefWorkClarificationNotes(sessionContext: SessionContext) {
  const downwardArrow = getSelectedDownwardArrow(sessionContext);
  const belief = getSelectedBelief(sessionContext);
  const review = getSelectedBeliefReview(sessionContext);
  const adaptiveBelief = getSelectedAdaptiveBelief(sessionContext);
  const homework = getSelectedBeliefHomework(sessionContext);

  return sessionContext.unclearPoints.filter((note) => {
    const lower = note.toLowerCase();

    if ((downwardArrow?.steps?.length ?? 0) > 0 && ["стрелк", "downward arrow", "arrow step"].some((marker) => lower.includes(marker))) {
      return false;
    }

    if (belief?.text && ["убежден", "belief text", "underlying belief", "core belief", "intermediate belief"].some((marker) => lower.includes(marker))) {
      return false;
    }

    if (belief?.type && ["тип убежден", "belief type"].some((marker) => lower.includes(marker))) {
      return false;
    }

    if (typeof review?.confidenceBefore === "number" && ["довер", "confidence before", "belief confidence"].some((marker) => lower.includes(marker))) {
      return false;
    }

    if ((review?.evidenceFor?.length ?? 0) > 0 && ["доказательств", "evidence for"].some((marker) => lower.includes(marker))) {
      return false;
    }

    if ((review?.evidenceAgainst?.length ?? 0) > 0 && ["против убежден", "evidence against"].some((marker) => lower.includes(marker))) {
      return false;
    }

    if ((review?.alternativeExplanations?.length ?? 0) > 0 && ["альтернатив", "alternative explanation"].some((marker) => lower.includes(marker))) {
      return false;
    }

    if ((review?.advantages?.length ?? 0) > 0 && ["сохранен", "keeping it", "advantages"].some((marker) => lower.includes(marker))) {
      return false;
    }

    if ((review?.disadvantages?.length ?? 0) > 0 && ["изменен", "changing it", "disadvantages"].some((marker) => lower.includes(marker))) {
      return false;
    }

    if (adaptiveBelief?.text && ["новое убежден", "adaptive belief", "new belief"].some((marker) => lower.includes(marker))) {
      return false;
    }

    if (typeof adaptiveBelief?.confidence0to100 === "number" && ["confidence in adaptive belief", "доверие к новому убеждению"].some((marker) => lower.includes(marker))) {
      return false;
    }

    if (typeof review?.confidenceAfter === "number" && ["confidence after", "после работы", "старому убеждению после"].some((marker) => lower.includes(marker))) {
      return false;
    }

    if (homework?.action && ["домаш", "homework", "experiment", "наблюден"].some((marker) => lower.includes(marker))) {
      return false;
    }

    return true;
  });
}

export function extractLocalBeliefWorkPatch(
  sessionContext: SessionContext,
  message: string,
  previousPrompt?: string,
): Partial<SessionContext> {
  const stage = sessionContext.meta.stage;

  if (stage === "BELIEF_WORK_THOUGHT_PICK") {
    const selectedThought = pickThoughtFromMessage(message, getBeliefWorkThoughtRefs(sessionContext));
    return syncBeliefWorkRuntimeState(sessionContext, {
      selectedThoughtId: selectedThought?.id,
      selectedBeliefId: getBeliefForThoughtFromCase(sessionContext, selectedThought?.id ?? "")?.id,
      downwardArrowAttemptCount: getDownwardArrowAttemptCountFromCase(sessionContext),
      beliefTypeConfirmed: isBeliefTypeConfirmedFromCase(sessionContext),
      beliefTextAttemptCount: getBeliefTextAttemptCountFromCase(sessionContext),
      beliefTypeAttemptCount: getBeliefTypeAttemptCountFromCase(sessionContext),
      beliefConfidenceBeforeAttemptCount: getBeliefConfidenceBeforeAttemptCountFromCase(sessionContext),
      beliefConfidenceAfterAttemptCount: getBeliefConfidenceAfterAttemptCountFromCase(sessionContext),
      beliefEvidenceForAttemptCount: getBeliefEvidenceForAttemptCountFromCase(sessionContext),
      beliefEvidenceAgainstAttemptCount: getBeliefEvidenceAgainstAttemptCountFromCase(sessionContext),
      completedBeliefIds: getCompletedBeliefIdsFromCase(sessionContext) ?? [],
    });
  }

  if (stage === "DOWNWARD_ARROW") {
    const selectedThoughtId = getEffectiveSelectedBeliefThoughtId(sessionContext);
    if (!selectedThoughtId) {
      return sessionContext;
    }

    if (!hasEnoughDownwardArrowDetail(message)) {
      return syncBeliefWorkRuntimeState(sessionContext, {
        selectedThoughtId,
        selectedBeliefId: getBeliefForThoughtFromCase(sessionContext, selectedThoughtId)?.id,
        downwardArrowAttemptCount: getDownwardArrowAttemptCountFromCase(sessionContext) + 1,
        beliefTypeConfirmed: isBeliefTypeConfirmedFromCase(sessionContext),
        beliefTextAttemptCount: getBeliefTextAttemptCountFromCase(sessionContext),
        beliefTypeAttemptCount: getBeliefTypeAttemptCountFromCase(sessionContext),
        beliefConfidenceBeforeAttemptCount: getBeliefConfidenceBeforeAttemptCountFromCase(sessionContext),
        beliefConfidenceAfterAttemptCount: getBeliefConfidenceAfterAttemptCountFromCase(sessionContext),
        beliefEvidenceForAttemptCount: getBeliefEvidenceForAttemptCountFromCase(sessionContext),
        beliefEvidenceAgainstAttemptCount: getBeliefEvidenceAgainstAttemptCountFromCase(sessionContext),
        completedBeliefIds: getCompletedBeliefIdsFromCase(sessionContext) ?? [],
      });
    }

    const nextContext = upsertDownwardArrowInCase(sessionContext, (current) => ({
      id: current?.id ?? `DA${listDownwardArrowsFromCase(sessionContext).length + 1}`,
      sessionId: sessionContext.caseDataV3.sessions[0]?.id ?? "S1",
      sourceThoughtId: selectedThoughtId,
      steps: parseDownwardArrowSteps(message),
      resultBeliefId: current?.resultBeliefId,
    }));

    return syncBeliefWorkRuntimeState(nextContext, {
      selectedThoughtId,
      selectedBeliefId: getBeliefForThoughtFromCase(nextContext, selectedThoughtId)?.id,
      downwardArrowAttemptCount: 0,
      beliefTypeConfirmed: isBeliefTypeConfirmedFromCase(nextContext),
      beliefTextAttemptCount: getBeliefTextAttemptCountFromCase(nextContext),
      beliefTypeAttemptCount: getBeliefTypeAttemptCountFromCase(nextContext),
      beliefConfidenceBeforeAttemptCount: getBeliefConfidenceBeforeAttemptCountFromCase(nextContext),
      beliefConfidenceAfterAttemptCount: getBeliefConfidenceAfterAttemptCountFromCase(nextContext),
      beliefEvidenceForAttemptCount: getBeliefEvidenceForAttemptCountFromCase(nextContext),
      beliefEvidenceAgainstAttemptCount: getBeliefEvidenceAgainstAttemptCountFromCase(nextContext),
      completedBeliefIds: getCompletedBeliefIdsFromCase(nextContext) ?? [],
    });
  }

  if (stage === "BELIEF_TEXT") {
    const selectedThoughtId = getEffectiveSelectedBeliefThoughtId(sessionContext);
    if (!selectedThoughtId) {
      return sessionContext;
    }

    if (isUnclearBeliefTextAnswer(message)) {
      return syncBeliefWorkRuntimeState(sessionContext, {
        selectedThoughtId,
        selectedBeliefId: getBeliefForThoughtFromCase(sessionContext, selectedThoughtId)?.id,
        beliefTypeConfirmed: isBeliefTypeConfirmedFromCase(sessionContext),
        beliefTextAttemptCount: getBeliefTextAttemptCountFromCase(sessionContext) + 1,
        beliefTypeAttemptCount: getBeliefTypeAttemptCountFromCase(sessionContext),
        beliefConfidenceBeforeAttemptCount: getBeliefConfidenceBeforeAttemptCountFromCase(sessionContext),
        beliefConfidenceAfterAttemptCount: getBeliefConfidenceAfterAttemptCountFromCase(sessionContext),
        beliefEvidenceForAttemptCount: getBeliefEvidenceForAttemptCountFromCase(sessionContext),
        beliefEvidenceAgainstAttemptCount: getBeliefEvidenceAgainstAttemptCountFromCase(sessionContext),
        completedBeliefIds: getCompletedBeliefIdsFromCase(sessionContext) ?? [],
      });
    }

    const belief = getBeliefForThoughtFromCase(sessionContext, selectedThoughtId);
    const nextContext = upsertBeliefInCase(sessionContext, (current) => ({
      id: current?.id ?? belief?.id ?? `BL${listBeliefsFromCase(sessionContext).length + 1}`,
      sessionId: sessionContext.caseDataV3.sessions[0]?.id ?? "S1",
      sourceThoughtId: selectedThoughtId,
      type: current?.type ?? belief?.type ?? "intermediate",
      text: normalizeSentence(message),
      confidence0to100: current?.confidence0to100,
    }));

    return syncBeliefWorkRuntimeState(nextContext, {
      selectedThoughtId,
      selectedBeliefId: getBeliefForThoughtFromCase(nextContext, selectedThoughtId)?.id,
      downwardArrowAttemptCount: 0,
      beliefTypeConfirmed: false,
      beliefTextAttemptCount: 0,
      beliefTypeAttemptCount: 0,
      beliefConfidenceBeforeAttemptCount: 0,
      beliefConfidenceAfterAttemptCount: 0,
      beliefEvidenceForAttemptCount: 0,
      beliefEvidenceAgainstAttemptCount: 0,
      completedBeliefIds: getCompletedBeliefIdsFromCase(nextContext) ?? [],
    });
  }

  if (stage === "BELIEF_TYPE") {
    const type = parseBeliefType(message);
    const nextContext = upsertBeliefInCase(sessionContext, (current) => ({
      ...current!,
      type: type ?? current!.type,
    }));
    return syncBeliefWorkRuntimeState(nextContext, {
      selectedThoughtId: getSelectedBeliefThoughtIdFromCase(nextContext),
      selectedBeliefId: getSelectedBeliefIdFromCase(nextContext) ?? getSelectedBelief(nextContext)?.id,
      downwardArrowAttemptCount: getDownwardArrowAttemptCountFromCase(nextContext),
      beliefTypeConfirmed: typeof type !== "undefined",
      beliefTextAttemptCount: getBeliefTextAttemptCountFromCase(nextContext),
      beliefTypeAttemptCount:
        typeof type !== "undefined"
          ? 0
          : getBeliefTypeAttemptCountFromCase(sessionContext) + 1,
      beliefConfidenceBeforeAttemptCount: getBeliefConfidenceBeforeAttemptCountFromCase(nextContext),
      beliefConfidenceAfterAttemptCount: getBeliefConfidenceAfterAttemptCountFromCase(nextContext),
      beliefEvidenceForAttemptCount: getBeliefEvidenceForAttemptCountFromCase(nextContext),
      beliefEvidenceAgainstAttemptCount: getBeliefEvidenceAgainstAttemptCountFromCase(nextContext),
      completedBeliefIds: getCompletedBeliefIdsFromCase(nextContext) ?? [],
    });
  }

  if (stage === "BELIEF_CONFIDENCE_BEFORE") {
    const score = extractScore(message, previousPrompt);
    if (typeof score !== "number") {
      return syncBeliefWorkRuntimeState(sessionContext, {
        selectedThoughtId: getSelectedBeliefThoughtIdFromCase(sessionContext),
        selectedBeliefId: getSelectedBeliefIdFromCase(sessionContext) ?? getSelectedBelief(sessionContext)?.id,
        downwardArrowAttemptCount: getDownwardArrowAttemptCountFromCase(sessionContext),
        beliefTypeConfirmed: isBeliefTypeConfirmedFromCase(sessionContext),
        beliefTextAttemptCount: getBeliefTextAttemptCountFromCase(sessionContext),
        beliefTypeAttemptCount: getBeliefTypeAttemptCountFromCase(sessionContext),
        beliefConfidenceBeforeAttemptCount: getBeliefConfidenceBeforeAttemptCountFromCase(sessionContext) + 1,
        beliefConfidenceAfterAttemptCount: getBeliefConfidenceAfterAttemptCountFromCase(sessionContext),
        beliefEvidenceForAttemptCount: getBeliefEvidenceForAttemptCountFromCase(sessionContext),
        beliefEvidenceAgainstAttemptCount: getBeliefEvidenceAgainstAttemptCountFromCase(sessionContext),
        completedBeliefIds: getCompletedBeliefIdsFromCase(sessionContext) ?? [],
      });
    }

    const withBelief = upsertBeliefInCase(sessionContext, (current) => ({
      ...current!,
      confidence0to100: score,
    }));
    const nextContext = upsertBeliefReviewInCase(withBelief, (current, beliefId) => ({
      id: current?.id ?? `BR${listBeliefReviewsFromCase(withBelief).length + 1}`,
      sessionId: withBelief.caseDataV3.sessions[0]?.id ?? "S1",
      beliefId,
      confidenceBefore: score,
      confidenceAfter: current?.confidenceAfter,
      evidenceFor: current?.evidenceFor ?? [],
      evidenceAgainst: current?.evidenceAgainst ?? [],
      alternativeExplanations: current?.alternativeExplanations ?? [],
      advantages: current?.advantages ?? [],
      disadvantages: current?.disadvantages ?? [],
      rationalResponse: current?.rationalResponse,
      newBeliefId: current?.newBeliefId,
    }));
    return syncBeliefWorkRuntimeState(nextContext, {
      selectedThoughtId: getSelectedBeliefThoughtIdFromCase(nextContext),
      selectedBeliefId: getSelectedBeliefIdFromCase(nextContext) ?? getSelectedBelief(nextContext)?.id,
      downwardArrowAttemptCount: getDownwardArrowAttemptCountFromCase(nextContext),
      beliefTypeConfirmed: isBeliefTypeConfirmedFromCase(nextContext),
      beliefTextAttemptCount: getBeliefTextAttemptCountFromCase(nextContext),
      beliefTypeAttemptCount: getBeliefTypeAttemptCountFromCase(nextContext),
      beliefConfidenceBeforeAttemptCount: 0,
      beliefConfidenceAfterAttemptCount: getBeliefConfidenceAfterAttemptCountFromCase(nextContext),
      beliefEvidenceForAttemptCount: getBeliefEvidenceForAttemptCountFromCase(nextContext),
      beliefEvidenceAgainstAttemptCount: getBeliefEvidenceAgainstAttemptCountFromCase(nextContext),
      completedBeliefIds: getCompletedBeliefIdsFromCase(nextContext) ?? [],
    });
  }

  if (stage === "BELIEF_EVIDENCE_FOR") {
    if (isUnclearEvidenceAnswer(message)) {
      return syncBeliefWorkRuntimeState(sessionContext, {
        selectedThoughtId: getSelectedBeliefThoughtIdFromCase(sessionContext),
        selectedBeliefId: getSelectedBeliefIdFromCase(sessionContext) ?? getSelectedBelief(sessionContext)?.id,
        downwardArrowAttemptCount: getDownwardArrowAttemptCountFromCase(sessionContext),
        beliefTypeConfirmed: isBeliefTypeConfirmedFromCase(sessionContext),
        beliefTextAttemptCount: getBeliefTextAttemptCountFromCase(sessionContext),
        beliefTypeAttemptCount: getBeliefTypeAttemptCountFromCase(sessionContext),
        beliefConfidenceBeforeAttemptCount: getBeliefConfidenceBeforeAttemptCountFromCase(sessionContext),
        beliefConfidenceAfterAttemptCount: getBeliefConfidenceAfterAttemptCountFromCase(sessionContext),
        beliefEvidenceForAttemptCount: getBeliefEvidenceForAttemptCountFromCase(sessionContext) + 1,
        beliefEvidenceAgainstAttemptCount: getBeliefEvidenceAgainstAttemptCountFromCase(sessionContext),
        completedBeliefIds: getCompletedBeliefIdsFromCase(sessionContext) ?? [],
      });
    }

    const nextContext = upsertBeliefReviewInCase(sessionContext, (current, beliefId) => ({
      id: current?.id ?? `BR${listBeliefReviewsFromCase(sessionContext).length + 1}`,
      sessionId: sessionContext.caseDataV3.sessions[0]?.id ?? "S1",
      beliefId,
      confidenceBefore: current?.confidenceBefore,
      confidenceAfter: current?.confidenceAfter,
      evidenceFor: uniqueStrings(splitIntoItems(message)),
      evidenceAgainst: current?.evidenceAgainst ?? [],
      alternativeExplanations: current?.alternativeExplanations ?? [],
      advantages: current?.advantages ?? [],
      disadvantages: current?.disadvantages ?? [],
      rationalResponse: current?.rationalResponse,
      newBeliefId: current?.newBeliefId,
    }));
    return syncBeliefWorkRuntimeState(nextContext, {
      selectedThoughtId: getSelectedBeliefThoughtIdFromCase(nextContext),
      selectedBeliefId: getSelectedBeliefIdFromCase(nextContext) ?? getSelectedBelief(nextContext)?.id,
      downwardArrowAttemptCount: getDownwardArrowAttemptCountFromCase(nextContext),
      beliefTypeConfirmed: isBeliefTypeConfirmedFromCase(nextContext),
      beliefTextAttemptCount: getBeliefTextAttemptCountFromCase(nextContext),
      beliefTypeAttemptCount: getBeliefTypeAttemptCountFromCase(nextContext),
      beliefConfidenceBeforeAttemptCount: getBeliefConfidenceBeforeAttemptCountFromCase(nextContext),
      beliefConfidenceAfterAttemptCount: getBeliefConfidenceAfterAttemptCountFromCase(nextContext),
      beliefEvidenceForAttemptCount: 0,
      beliefEvidenceAgainstAttemptCount: getBeliefEvidenceAgainstAttemptCountFromCase(nextContext),
      completedBeliefIds: getCompletedBeliefIdsFromCase(nextContext) ?? [],
    });
  }

  if (stage === "BELIEF_EVIDENCE_AGAINST") {
    if (isUnclearEvidenceAnswer(message)) {
      return syncBeliefWorkRuntimeState(sessionContext, {
        selectedThoughtId: getSelectedBeliefThoughtIdFromCase(sessionContext),
        selectedBeliefId: getSelectedBeliefIdFromCase(sessionContext) ?? getSelectedBelief(sessionContext)?.id,
        downwardArrowAttemptCount: getDownwardArrowAttemptCountFromCase(sessionContext),
        beliefTypeConfirmed: isBeliefTypeConfirmedFromCase(sessionContext),
        beliefTextAttemptCount: getBeliefTextAttemptCountFromCase(sessionContext),
        beliefTypeAttemptCount: getBeliefTypeAttemptCountFromCase(sessionContext),
        beliefConfidenceBeforeAttemptCount: getBeliefConfidenceBeforeAttemptCountFromCase(sessionContext),
        beliefConfidenceAfterAttemptCount: getBeliefConfidenceAfterAttemptCountFromCase(sessionContext),
        beliefEvidenceForAttemptCount: getBeliefEvidenceForAttemptCountFromCase(sessionContext),
        beliefEvidenceAgainstAttemptCount: getBeliefEvidenceAgainstAttemptCountFromCase(sessionContext) + 1,
        completedBeliefIds: getCompletedBeliefIdsFromCase(sessionContext) ?? [],
      });
    }

    const nextContext = upsertBeliefReviewInCase(sessionContext, (current, beliefId) => ({
      id: current?.id ?? `BR${listBeliefReviewsFromCase(sessionContext).length + 1}`,
      sessionId: sessionContext.caseDataV3.sessions[0]?.id ?? "S1",
      beliefId,
      confidenceBefore: current?.confidenceBefore,
      confidenceAfter: current?.confidenceAfter,
      evidenceFor: current?.evidenceFor ?? [],
      evidenceAgainst: uniqueStrings(splitIntoItems(message)),
      alternativeExplanations: current?.alternativeExplanations ?? [],
      advantages: current?.advantages ?? [],
      disadvantages: current?.disadvantages ?? [],
      rationalResponse: current?.rationalResponse,
      newBeliefId: current?.newBeliefId,
    }));
    return syncBeliefWorkRuntimeState(nextContext, {
      selectedThoughtId: getSelectedBeliefThoughtIdFromCase(nextContext),
      selectedBeliefId: getSelectedBeliefIdFromCase(nextContext) ?? getSelectedBelief(nextContext)?.id,
      downwardArrowAttemptCount: getDownwardArrowAttemptCountFromCase(nextContext),
      beliefTypeConfirmed: isBeliefTypeConfirmedFromCase(nextContext),
      beliefTextAttemptCount: getBeliefTextAttemptCountFromCase(nextContext),
      beliefTypeAttemptCount: getBeliefTypeAttemptCountFromCase(nextContext),
      beliefConfidenceBeforeAttemptCount: getBeliefConfidenceBeforeAttemptCountFromCase(nextContext),
      beliefConfidenceAfterAttemptCount: getBeliefConfidenceAfterAttemptCountFromCase(nextContext),
      beliefEvidenceForAttemptCount: getBeliefEvidenceForAttemptCountFromCase(nextContext),
      beliefEvidenceAgainstAttemptCount: 0,
      completedBeliefIds: getCompletedBeliefIdsFromCase(nextContext) ?? [],
    });
  }

  if (stage === "BELIEF_ALTERNATIVES") {
    if (isUnclearAlternativeAnswer(message)) {
      return syncBeliefWorkRuntimeState(sessionContext, {
        selectedThoughtId: getSelectedBeliefThoughtIdFromCase(sessionContext),
        selectedBeliefId: getSelectedBeliefIdFromCase(sessionContext) ?? getSelectedBelief(sessionContext)?.id,
        downwardArrowAttemptCount: getDownwardArrowAttemptCountFromCase(sessionContext),
        beliefTypeConfirmed: isBeliefTypeConfirmedFromCase(sessionContext),
        beliefTextAttemptCount: getBeliefTextAttemptCountFromCase(sessionContext),
        beliefTypeAttemptCount: getBeliefTypeAttemptCountFromCase(sessionContext),
        beliefConfidenceBeforeAttemptCount: getBeliefConfidenceBeforeAttemptCountFromCase(sessionContext),
        beliefConfidenceAfterAttemptCount: getBeliefConfidenceAfterAttemptCountFromCase(sessionContext),
        beliefEvidenceForAttemptCount: getBeliefEvidenceForAttemptCountFromCase(sessionContext),
        beliefEvidenceAgainstAttemptCount: getBeliefEvidenceAgainstAttemptCountFromCase(sessionContext),
        beliefAlternativesAttemptCount: getBeliefAlternativesAttemptCountFromCase(sessionContext) + 1,
        beliefAdvantagesAttemptCount: getBeliefAdvantagesAttemptCountFromCase(sessionContext),
        beliefDisadvantagesAttemptCount: getBeliefDisadvantagesAttemptCountFromCase(sessionContext),
        completedBeliefIds: getCompletedBeliefIdsFromCase(sessionContext) ?? [],
      });
    }

    const nextContext = upsertBeliefReviewInCase(sessionContext, (current, beliefId) => ({
      id: current?.id ?? `BR${listBeliefReviewsFromCase(sessionContext).length + 1}`,
      sessionId: sessionContext.caseDataV3.sessions[0]?.id ?? "S1",
      beliefId,
      confidenceBefore: current?.confidenceBefore,
      confidenceAfter: current?.confidenceAfter,
      evidenceFor: current?.evidenceFor ?? [],
      evidenceAgainst: current?.evidenceAgainst ?? [],
      alternativeExplanations: uniqueStrings(splitIntoItems(message)),
      advantages: current?.advantages ?? [],
      disadvantages: current?.disadvantages ?? [],
      rationalResponse: current?.rationalResponse,
      newBeliefId: current?.newBeliefId,
    }));
    return syncBeliefWorkRuntimeState(nextContext, {
      selectedThoughtId: getSelectedBeliefThoughtIdFromCase(nextContext),
      selectedBeliefId: getSelectedBeliefIdFromCase(nextContext) ?? getSelectedBelief(nextContext)?.id,
      downwardArrowAttemptCount: getDownwardArrowAttemptCountFromCase(nextContext),
      beliefTypeConfirmed: isBeliefTypeConfirmedFromCase(nextContext),
      beliefTextAttemptCount: getBeliefTextAttemptCountFromCase(nextContext),
      beliefTypeAttemptCount: getBeliefTypeAttemptCountFromCase(nextContext),
      beliefConfidenceBeforeAttemptCount: getBeliefConfidenceBeforeAttemptCountFromCase(nextContext),
      beliefConfidenceAfterAttemptCount: getBeliefConfidenceAfterAttemptCountFromCase(nextContext),
      beliefEvidenceForAttemptCount: getBeliefEvidenceForAttemptCountFromCase(nextContext),
      beliefEvidenceAgainstAttemptCount: getBeliefEvidenceAgainstAttemptCountFromCase(nextContext),
      beliefAlternativesAttemptCount: 0,
      beliefAdvantagesAttemptCount: getBeliefAdvantagesAttemptCountFromCase(nextContext),
      beliefDisadvantagesAttemptCount: getBeliefDisadvantagesAttemptCountFromCase(nextContext),
      completedBeliefIds: getCompletedBeliefIdsFromCase(nextContext) ?? [],
    });
  }

  if (stage === "BELIEF_ADVANTAGES") {
    if (isUnclearAdvantagesOrDisadvantagesAnswer(message)) {
      return syncBeliefWorkRuntimeState(sessionContext, {
        selectedThoughtId: getSelectedBeliefThoughtIdFromCase(sessionContext),
        selectedBeliefId: getSelectedBeliefIdFromCase(sessionContext) ?? getSelectedBelief(sessionContext)?.id,
        downwardArrowAttemptCount: getDownwardArrowAttemptCountFromCase(sessionContext),
        beliefTypeConfirmed: isBeliefTypeConfirmedFromCase(sessionContext),
        beliefTextAttemptCount: getBeliefTextAttemptCountFromCase(sessionContext),
        beliefTypeAttemptCount: getBeliefTypeAttemptCountFromCase(sessionContext),
        beliefConfidenceBeforeAttemptCount: getBeliefConfidenceBeforeAttemptCountFromCase(sessionContext),
        beliefConfidenceAfterAttemptCount: getBeliefConfidenceAfterAttemptCountFromCase(sessionContext),
        beliefEvidenceForAttemptCount: getBeliefEvidenceForAttemptCountFromCase(sessionContext),
        beliefEvidenceAgainstAttemptCount: getBeliefEvidenceAgainstAttemptCountFromCase(sessionContext),
        beliefAlternativesAttemptCount: getBeliefAlternativesAttemptCountFromCase(sessionContext),
        beliefAdvantagesAttemptCount: getBeliefAdvantagesAttemptCountFromCase(sessionContext) + 1,
        beliefDisadvantagesAttemptCount: getBeliefDisadvantagesAttemptCountFromCase(sessionContext),
        completedBeliefIds: getCompletedBeliefIdsFromCase(sessionContext) ?? [],
      });
    }

    const nextContext = upsertBeliefReviewInCase(sessionContext, (current, beliefId) => ({
      id: current?.id ?? `BR${listBeliefReviewsFromCase(sessionContext).length + 1}`,
      sessionId: sessionContext.caseDataV3.sessions[0]?.id ?? "S1",
      beliefId,
      confidenceBefore: current?.confidenceBefore,
      confidenceAfter: current?.confidenceAfter,
      evidenceFor: current?.evidenceFor ?? [],
      evidenceAgainst: current?.evidenceAgainst ?? [],
      alternativeExplanations: current?.alternativeExplanations ?? [],
      advantages: uniqueStrings(splitIntoItems(message)),
      disadvantages: current?.disadvantages ?? [],
      rationalResponse: current?.rationalResponse,
      newBeliefId: current?.newBeliefId,
    }));
    return syncBeliefWorkRuntimeState(nextContext, {
      selectedThoughtId: getSelectedBeliefThoughtIdFromCase(nextContext),
      selectedBeliefId: getSelectedBeliefIdFromCase(nextContext) ?? getSelectedBelief(nextContext)?.id,
      downwardArrowAttemptCount: getDownwardArrowAttemptCountFromCase(nextContext),
      beliefTypeConfirmed: isBeliefTypeConfirmedFromCase(nextContext),
      beliefTextAttemptCount: getBeliefTextAttemptCountFromCase(nextContext),
      beliefTypeAttemptCount: getBeliefTypeAttemptCountFromCase(nextContext),
      beliefConfidenceBeforeAttemptCount: getBeliefConfidenceBeforeAttemptCountFromCase(nextContext),
      beliefConfidenceAfterAttemptCount: getBeliefConfidenceAfterAttemptCountFromCase(nextContext),
      beliefEvidenceForAttemptCount: getBeliefEvidenceForAttemptCountFromCase(nextContext),
      beliefEvidenceAgainstAttemptCount: getBeliefEvidenceAgainstAttemptCountFromCase(nextContext),
      beliefAlternativesAttemptCount: getBeliefAlternativesAttemptCountFromCase(nextContext),
      beliefAdvantagesAttemptCount: 0,
      beliefDisadvantagesAttemptCount: getBeliefDisadvantagesAttemptCountFromCase(nextContext),
      completedBeliefIds: getCompletedBeliefIdsFromCase(nextContext) ?? [],
    });
  }

  if (stage === "BELIEF_DISADVANTAGES") {
    if (isUnclearAdvantagesOrDisadvantagesAnswer(message)) {
      return syncBeliefWorkRuntimeState(sessionContext, {
        selectedThoughtId: getSelectedBeliefThoughtIdFromCase(sessionContext),
        selectedBeliefId: getSelectedBeliefIdFromCase(sessionContext) ?? getSelectedBelief(sessionContext)?.id,
        downwardArrowAttemptCount: getDownwardArrowAttemptCountFromCase(sessionContext),
        beliefTypeConfirmed: isBeliefTypeConfirmedFromCase(sessionContext),
        beliefTextAttemptCount: getBeliefTextAttemptCountFromCase(sessionContext),
        beliefTypeAttemptCount: getBeliefTypeAttemptCountFromCase(sessionContext),
        beliefConfidenceBeforeAttemptCount: getBeliefConfidenceBeforeAttemptCountFromCase(sessionContext),
        beliefConfidenceAfterAttemptCount: getBeliefConfidenceAfterAttemptCountFromCase(sessionContext),
        beliefEvidenceForAttemptCount: getBeliefEvidenceForAttemptCountFromCase(sessionContext),
        beliefEvidenceAgainstAttemptCount: getBeliefEvidenceAgainstAttemptCountFromCase(sessionContext),
        beliefAlternativesAttemptCount: getBeliefAlternativesAttemptCountFromCase(sessionContext),
        beliefAdvantagesAttemptCount: getBeliefAdvantagesAttemptCountFromCase(sessionContext),
        beliefDisadvantagesAttemptCount: getBeliefDisadvantagesAttemptCountFromCase(sessionContext) + 1,
        completedBeliefIds: getCompletedBeliefIdsFromCase(sessionContext) ?? [],
      });
    }

    const nextContext = upsertBeliefReviewInCase(sessionContext, (current, beliefId) => ({
      id: current?.id ?? `BR${listBeliefReviewsFromCase(sessionContext).length + 1}`,
      sessionId: sessionContext.caseDataV3.sessions[0]?.id ?? "S1",
      beliefId,
      confidenceBefore: current?.confidenceBefore,
      confidenceAfter: current?.confidenceAfter,
      evidenceFor: current?.evidenceFor ?? [],
      evidenceAgainst: current?.evidenceAgainst ?? [],
      alternativeExplanations: current?.alternativeExplanations ?? [],
      advantages: current?.advantages ?? [],
      disadvantages: uniqueStrings(splitIntoItems(message)),
      rationalResponse: current?.rationalResponse,
      newBeliefId: current?.newBeliefId,
    }));
    return syncBeliefWorkRuntimeState(nextContext, {
      selectedThoughtId: getSelectedBeliefThoughtIdFromCase(nextContext),
      selectedBeliefId: getSelectedBeliefIdFromCase(nextContext) ?? getSelectedBelief(nextContext)?.id,
      downwardArrowAttemptCount: getDownwardArrowAttemptCountFromCase(nextContext),
      beliefTypeConfirmed: isBeliefTypeConfirmedFromCase(nextContext),
      beliefTextAttemptCount: getBeliefTextAttemptCountFromCase(nextContext),
      beliefTypeAttemptCount: getBeliefTypeAttemptCountFromCase(nextContext),
      beliefConfidenceBeforeAttemptCount: getBeliefConfidenceBeforeAttemptCountFromCase(nextContext),
      beliefConfidenceAfterAttemptCount: getBeliefConfidenceAfterAttemptCountFromCase(nextContext),
      beliefEvidenceForAttemptCount: getBeliefEvidenceForAttemptCountFromCase(nextContext),
      beliefEvidenceAgainstAttemptCount: getBeliefEvidenceAgainstAttemptCountFromCase(nextContext),
      beliefAlternativesAttemptCount: getBeliefAlternativesAttemptCountFromCase(nextContext),
      beliefAdvantagesAttemptCount: getBeliefAdvantagesAttemptCountFromCase(nextContext),
      beliefDisadvantagesAttemptCount: 0,
      completedBeliefIds: getCompletedBeliefIdsFromCase(nextContext) ?? [],
    });
  }

  if (stage === "ADAPTIVE_BELIEF") {
    const normalizedMessage = normalizeSentence(message);
    const text = parseAdaptiveBeliefText(message);
    return upsertAdaptiveBeliefInCase(sessionContext, (current, sourceBeliefId) => ({
      id: current?.id ?? `AB${listAdaptiveBeliefsFromCase(sessionContext).length + 1}`,
      sessionId: sessionContext.caseDataV3.sessions[0]?.id ?? "S1",
      sourceBeliefId,
      text: text ?? "",
      sourceText: text && text !== normalizedMessage ? normalizedMessage : undefined,
      confidence0to100: current?.confidence0to100,
    }));
  }

  if (stage === "ADAPTIVE_BELIEF_CONFIDENCE") {
    return upsertAdaptiveBeliefInCase(sessionContext, (current, sourceBeliefId) => ({
      id: current?.id ?? `AB${listAdaptiveBeliefsFromCase(sessionContext).length + 1}`,
      sessionId: sessionContext.caseDataV3.sessions[0]?.id ?? "S1",
      sourceBeliefId,
      text: current?.text ?? "",
      sourceText: current?.sourceText,
      confidence0to100: extractScore(message, previousPrompt),
    }));
  }

  if (stage === "BELIEF_CONFIDENCE_AFTER") {
    const score = extractScore(message, previousPrompt);
    if (typeof score !== "number") {
      return syncBeliefWorkRuntimeState(sessionContext, {
        selectedThoughtId: getSelectedBeliefThoughtIdFromCase(sessionContext),
        selectedBeliefId: getSelectedBeliefIdFromCase(sessionContext) ?? getSelectedBelief(sessionContext)?.id,
        downwardArrowAttemptCount: getDownwardArrowAttemptCountFromCase(sessionContext),
        beliefTypeConfirmed: isBeliefTypeConfirmedFromCase(sessionContext),
        beliefTextAttemptCount: getBeliefTextAttemptCountFromCase(sessionContext),
        beliefTypeAttemptCount: getBeliefTypeAttemptCountFromCase(sessionContext),
        beliefConfidenceBeforeAttemptCount: getBeliefConfidenceBeforeAttemptCountFromCase(sessionContext),
        beliefConfidenceAfterAttemptCount: getBeliefConfidenceAfterAttemptCountFromCase(sessionContext) + 1,
        beliefEvidenceForAttemptCount: getBeliefEvidenceForAttemptCountFromCase(sessionContext),
        beliefEvidenceAgainstAttemptCount: getBeliefEvidenceAgainstAttemptCountFromCase(sessionContext),
        beliefAdvantagesAttemptCount: getBeliefAdvantagesAttemptCountFromCase(sessionContext),
        beliefDisadvantagesAttemptCount: getBeliefDisadvantagesAttemptCountFromCase(sessionContext),
        completedBeliefIds: getCompletedBeliefIdsFromCase(sessionContext) ?? [],
      });
    }

    const nextContext = upsertBeliefReviewInCase(sessionContext, (current, beliefId) => ({
      id: current?.id ?? `BR${listBeliefReviewsFromCase(sessionContext).length + 1}`,
      sessionId: sessionContext.caseDataV3.sessions[0]?.id ?? "S1",
      beliefId,
      confidenceBefore: current?.confidenceBefore,
      confidenceAfter: score,
      evidenceFor: current?.evidenceFor ?? [],
      evidenceAgainst: current?.evidenceAgainst ?? [],
      alternativeExplanations: current?.alternativeExplanations ?? [],
      advantages: current?.advantages ?? [],
      disadvantages: current?.disadvantages ?? [],
      rationalResponse: current?.rationalResponse,
      newBeliefId: current?.newBeliefId,
    }));
    return syncBeliefWorkRuntimeState(nextContext, {
      selectedThoughtId: getSelectedBeliefThoughtIdFromCase(nextContext),
      selectedBeliefId: getSelectedBeliefIdFromCase(nextContext) ?? getSelectedBelief(nextContext)?.id,
      downwardArrowAttemptCount: getDownwardArrowAttemptCountFromCase(nextContext),
      beliefTypeConfirmed: isBeliefTypeConfirmedFromCase(nextContext),
      beliefTextAttemptCount: getBeliefTextAttemptCountFromCase(nextContext),
      beliefTypeAttemptCount: getBeliefTypeAttemptCountFromCase(nextContext),
      beliefConfidenceBeforeAttemptCount: getBeliefConfidenceBeforeAttemptCountFromCase(nextContext),
      beliefConfidenceAfterAttemptCount: 0,
      beliefEvidenceForAttemptCount: getBeliefEvidenceForAttemptCountFromCase(nextContext),
      beliefEvidenceAgainstAttemptCount: getBeliefEvidenceAgainstAttemptCountFromCase(nextContext),
      completedBeliefIds: getCompletedBeliefIdsFromCase(nextContext) ?? [],
    });
  }

  if (stage === "BELIEF_HOMEWORK") {
    const normalizedMessage = normalizeSentence(message);
    const actionText = extractHomeworkActionText(message) ?? "";
    return upsertBeliefHomeworkInCase(
      sessionContext,
      actionText,
      actionText && actionText !== normalizedMessage ? normalizedMessage : undefined,
    );
  }

  return {};
}

export function mergeBeliefWorkContext(current: SessionContext, localPatched: SessionContext) {
  const mergedBase: SessionContext = {
    ...current,
    ...localPatched,
    caseDataV3: {
      ...current.caseDataV3,
      ...localPatched.caseDataV3,
      progress: {
        ...current.caseDataV3.progress,
        ...localPatched.caseDataV3.progress,
        completedProtocols: Array.from(new Set([
          ...current.caseDataV3.progress.completedProtocols,
          ...localPatched.caseDataV3.progress.completedProtocols,
        ])),
      },
    },
  };

  return syncBeliefWorkRuntimeState(
    writeBeliefWorkDataToCase(
      mergedBase,
      listDownwardArrowsFromCase(localPatched),
      listBeliefsFromCase(localPatched),
      listBeliefReviewsFromCase(localPatched),
      listAdaptiveBeliefsFromCase(localPatched),
      listBehavioralExperimentsFromCase(localPatched),
    ),
    {
      selectedThoughtId: getSelectedBeliefThoughtIdFromCase(localPatched) ?? getSelectedBeliefThoughtIdFromCase(current),
      selectedBeliefId: getSelectedBeliefIdFromCase(localPatched) ?? getSelectedBeliefIdFromCase(current),
      downwardArrowAttemptCount: Math.max(
        getDownwardArrowAttemptCountFromCase(localPatched),
        getDownwardArrowAttemptCountFromCase(current),
      ),
      beliefTypeConfirmed: isBeliefTypeConfirmedFromCase(localPatched) || isBeliefTypeConfirmedFromCase(current),
      beliefTextAttemptCount: Math.max(
        getBeliefTextAttemptCountFromCase(localPatched),
        getBeliefTextAttemptCountFromCase(current),
      ),
      beliefTypeAttemptCount: Math.max(
        getBeliefTypeAttemptCountFromCase(localPatched),
        getBeliefTypeAttemptCountFromCase(current),
      ),
      beliefConfidenceBeforeAttemptCount: Math.max(
        getBeliefConfidenceBeforeAttemptCountFromCase(localPatched),
        getBeliefConfidenceBeforeAttemptCountFromCase(current),
      ),
      beliefConfidenceAfterAttemptCount: Math.max(
        getBeliefConfidenceAfterAttemptCountFromCase(localPatched),
        getBeliefConfidenceAfterAttemptCountFromCase(current),
      ),
      beliefEvidenceForAttemptCount: Math.max(
        getBeliefEvidenceForAttemptCountFromCase(localPatched),
        getBeliefEvidenceForAttemptCountFromCase(current),
      ),
      beliefEvidenceAgainstAttemptCount: Math.max(
        getBeliefEvidenceAgainstAttemptCountFromCase(localPatched),
        getBeliefEvidenceAgainstAttemptCountFromCase(current),
      ),
      beliefAlternativesAttemptCount: Math.max(
        getBeliefAlternativesAttemptCountFromCase(localPatched),
        getBeliefAlternativesAttemptCountFromCase(current),
      ),
      beliefAdvantagesAttemptCount: Math.max(
        getBeliefAdvantagesAttemptCountFromCase(localPatched),
        getBeliefAdvantagesAttemptCountFromCase(current),
      ),
      beliefDisadvantagesAttemptCount: Math.max(
        getBeliefDisadvantagesAttemptCountFromCase(localPatched),
        getBeliefDisadvantagesAttemptCountFromCase(current),
      ),
      completedBeliefIds: getCompletedBeliefIdsFromCase(localPatched) ?? getCompletedBeliefIdsFromCase(current),
    },
  );
}
