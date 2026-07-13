import { updateRisksFromMessage } from "../../cbt/riskChecker";
import type { SessionContext } from "../../cbt/sessionContext";
import {
  type CaseGoalView,
  type CaseProblemView,
  type CaseThoughtRecordView,
  deriveCaseDuplicationReadModel,
  replaceGoalsInCase,
  updateProblemInCase,
  updateThoughtRecordInCase,
} from "../../cbt/caseModelV3Runtime";
import type { SlotState } from "../../cbt/slotModel";
import {
  updateSlot,
  markSlotFilled,
  isSlotEmpty,
} from "../../cbt/slotModel";
import {
  extractCanonicalEmotions,
  hasThoughtMarker,
  extractAutomaticThoughts,
  looksLikeBodyReaction,
  looksLikeNoBodyReaction,
  extractBodyReactions,
  normalizeBodyReactions,
  looksLikeBehavior,
  looksLikeConsequence,
  classifyRawThoughtStatement,
} from "../../normalizer";
import { normalizeWhitespace, uniqueStrings } from "../../utils/normalize";
import { sanitizeAutomaticThoughts } from "../../utils/thoughtSanitizer";

const COMMON_WORDS = new Set([
  // RU
  "привет", "здравствуйте", "здравствуй", "пожалуйста", "хорошо", "плохо",
  "тревога", "злость", "страх", "паника", "стресс", "устал", "боль",
  "не знаю", "нормально", "интересно", "понятно", "спасибо",
  "да", "нет", "ок", "ладно", "ага", "угу",
  "просто", "кстати", "короче", "блин", "черт",
  "помогите", "помощь", "нужна помощь",
  // EN
  "hello", "hi", "hey", "please", "thanks", "thank you", "sorry",
  "good", "bad", "fine", "okay", "yes", "no",
  "anxious", "angry", "scared", "stressed", "tired",
  "don't know", "normal", "interesting", "got it", "understood",
  "help", "need help", "worried", "confused", "sad",
]);

function extractName(message: string): string | undefined {
  const trimmed = message.trim();

  // Explicit name declarations: "Меня зовут Илья", "Обращайтесь ко мне Вика"
  const explicitMatch = trimmed.match(
    /(?:меня зовут|обращайтесь ко мне|my name is|call me|i'm|i am)\s+([А-ЯA-ZЁ][а-яa-zё-]+(?:\s+[А-ЯA-ZЁ][а-яa-zё-]+)?)$/i,
  );
  if (explicitMatch?.[1]) {
    return explicitMatch[1].trim();
  }

  // "я NAME" pattern — require that the response is ONLY "я NAME"
  const yaMatch = trimmed.match(/^я\s+([А-ЯA-ZЁ][а-яa-zё-]+(?:\s+[А-ЯA-ZЁ][а-яa-zё-]+)?)$/i);
  if (yaMatch?.[1]) {
    const candidate = yaMatch[1].trim();
    const lower = candidate.toLowerCase();
    if (!COMMON_WORDS.has(lower) && candidate.length >= 2 && candidate.length <= 30) {
      return candidate;
    }
  }

  // Standalone name: single word or "FirstName LastName" with proper capitalization
  const standaloneMatch = trimmed.match(/^([А-ЯA-ZЁ][а-яa-zё-]+(?:\s+[А-ЯA-ZЁ][а-яa-zё-]+)?)$/);
  if (standaloneMatch?.[1]) {
    const candidate = standaloneMatch[1].trim();
    const lower = candidate.toLowerCase();
    if (!COMMON_WORDS.has(lower) && candidate.length >= 2 && candidate.length <= 30) {
      return candidate;
    }
  }

  return undefined;
}

function usesTenPointScale(text: string | undefined) {
  if (!text) {
    return false;
  }

  const lower = text.toLowerCase();
  return [
    "/10",
    "из 10",
    "0 до 10",
    "от 0 до 10",
    "out of 10",
    "0 to 10",
    "from 0 to 10",
    "scale of 0 to 10",
  ].some((marker) => lower.includes(marker));
}

function normalizeScoreToHundred(
  score: number,
  message: string,
  previousPrompt?: string,
) {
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
  if (score > 100) {
    return undefined;
  }

  return normalizeScoreToHundred(score, message, previousPrompt);
}

function extractAllScores(message: string, previousPrompt?: string) {
  return Array.from(message.matchAll(/\b(100|[1-9]?\d)\b/g))
    .map((match) => Number(match[1]))
    .filter((score) => Number.isFinite(score) && score >= 0 && score <= 100)
    .map((score) => normalizeScoreToHundred(score, message, previousPrompt));
}

function normalizeSentence(value: string): string {
  return normalizeWhitespace(value);
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function stripFragmentOnce(source: string, fragment: string) {
  const escaped = escapeRegExp(fragment.trim());
  return source
    .replace(new RegExp(`(?:,|\\s|-|—)?${escaped}(?:,|\\s)?`, "iu"), " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[,-]\s*$/u, "")
    .trim();
}

function extractTimePlacePeople(message: string): string | undefined {
  const normalized = normalizeSentence(message);
  const lower = normalized.toLowerCase();
  const fragments: string[] = [];

  const timeMarkers = [
    "сегодня",
    "вчера",
    "завтра",
    "сейчас",
    "утром",
    "днем",
    "вечером",
    "ночью",
    "на прошлой неделе",
    "на этой неделе",
    "в прошлый понедельник",
    "в прошлый вторник",
    "в прошлую среду",
    "в прошлый четверг",
    "в прошлую пятницу",
    "в прошлую субботу",
    "в прошлое воскресенье",
    "в понедельник",
    "во вторник",
    "в среду",
    "в четверг",
    "в пятницу",
    "в субботу",
    "в воскресенье",
    "today",
    "yesterday",
    "tomorrow",
    "this morning",
    "this evening",
    "on monday",
    "on tuesday",
    "on wednesday",
    "on thursday",
    "on friday",
    "on saturday",
    "on sunday",
  ];

  const placeMarkers = [
    "на работе",
    "дома",
    "в офисе",
    "в кабинете",
    "в магазине",
    "в машине",
    "в метро",
    "в школе",
    "в университете",
    "at work",
    "at home",
    "in the office",
    "in class",
    "in the car",
    "in the store",
  ];

  const peoplePatterns = [
    /\b(с|со)\s+(коллегой|коллегами|начальником|руководителем|мужем|женой|партнером|другом|друзьями|мамой|папой|родителями|клиентом|клиентами)\b/iu,
    /\b(with)\s+(my boss|colleague|colleagues|partner|friend|friends|mother|father|parents|client|clients)\b/iu,
  ];

  const matchedTime = timeMarkers.find((marker) => lower.includes(marker));
  if (matchedTime) {
    fragments.push(matchedTime);
  }

  const matchedPlace = placeMarkers.find((marker) => lower.includes(marker));
  if (matchedPlace) {
    fragments.push(matchedPlace);
  }

  for (const pattern of peoplePatterns) {
    const match = normalized.match(pattern);
    if (match) {
      fragments.push(match[0]);
      break;
    }
  }

  if (fragments.length === 0) {
    return undefined;
  }

  return fragments.join(", ");
}

function extractSituationCore(message: string, timePlacePeople?: string) {
  let normalized = normalizeSentence(message);

  if (timePlacePeople) {
    for (const fragment of timePlacePeople.split(",")) {
      const trimmed = fragment.trim();
      if (trimmed) {
        normalized = stripFragmentOnce(normalized, trimmed);
      }
    }
  }

  normalized = normalized
    .replace(/(?:,|\s)*(?:это было|it was)\s*$/iu, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[,-]\s*$/u, "")
    .trim();

  return normalized || normalizeSentence(message);
}

function sameEmotionName(left: string, right: string) {
  return left.trim().toLowerCase() === right.trim().toLowerCase();
}

function parseEmotionIntensityAssignments(
  message: string,
  candidateNames: string[],
  previousPrompt?: string,
): Array<{ name: string; intensity0to100: number }> {
  const assignments: Array<{ name: string; intensity0to100: number }> = [];

  for (const name of candidateNames) {
    const escaped = escapeRegExp(name);
    const forwardPattern = new RegExp(
      `${escaped}[^\\d]{0,16}(100|[1-9]?\\d)(?:\\s*(?:\\/|из)\\s*100)?`,
      "i",
    );
    const backwardPattern = new RegExp(
      `(100|[1-9]?\\d)(?:\\s*(?:\\/|из)\\s*100)?[^\\p{L}\\p{N}]{0,8}${escaped}`,
      "iu",
    );
    const match = message.match(forwardPattern) ?? message.match(backwardPattern);
    if (!match) {
      continue;
    }

    const intensity = Number(match[1]);
    if (!Number.isFinite(intensity) || intensity < 0 || intensity > 100) {
      continue;
    }

    assignments.push({
      name,
      intensity0to100: normalizeScoreToHundred(intensity, message, previousPrompt),
    });
  }

  return assignments;
}

function mergeEmotionUpdates(
  existing: CaseThoughtRecordView["emotions"],
  fallbackEmotionNames: string[],
  detectedEmotionNames: string[],
  message: string,
  previousPrompt?: string,
  score?: number,
) {
  const nextEmotions = [...existing];
  const candidateNames = uniqueStrings([
    ...nextEmotions.map((emotion) => emotion.name),
    ...fallbackEmotionNames,
    ...detectedEmotionNames,
  ]);
  const explicitAssignments = parseEmotionIntensityAssignments(
    message,
    candidateNames,
    previousPrompt,
  );
  const unresolvedEmotionNames = nextEmotions.length > 0
    ? nextEmotions
        .filter((emotion) => typeof emotion.intensity0to100 !== "number")
        .map((emotion) => emotion.name)
    : candidateNames;

  const upsertEmotion = (name: string, intensity0to100?: number) => {
    const existingIndex = nextEmotions.findIndex((emotion) =>
      sameEmotionName(emotion.name, name),
    );

    if (existingIndex >= 0) {
      nextEmotions[existingIndex] = {
        ...nextEmotions[existingIndex],
        intensity0to100: intensity0to100 ?? nextEmotions[existingIndex].intensity0to100,
      };
      return;
    }

    nextEmotions.push({
      name,
      intensity0to100,
    });
  };

  if (explicitAssignments.length > 0) {
    for (const assignment of explicitAssignments) {
      upsertEmotion(assignment.name, assignment.intensity0to100);
    }

    return nextEmotions;
  }

  if (detectedEmotionNames.length > 0) {
    for (const emotionName of detectedEmotionNames) {
      const nextIntensity = detectedEmotionNames.length === 1 ? score : undefined;
      upsertEmotion(emotionName, nextIntensity);
    }

    return nextEmotions;
  }

  const scores = extractAllScores(message, previousPrompt);
  if (scores.length > 0 && candidateNames.length > 0) {
    const targetNames = unresolvedEmotionNames;

    if (scores.length === 1 && targetNames.length > 1) {
      return nextEmotions;
    }

    targetNames.slice(0, scores.length).forEach((name, index) => {
      upsertEmotion(name, scores[index]);
    });

    return nextEmotions;
  }

  if (score !== undefined && nextEmotions.length > 0) {
    const missingIntensityIndex = nextEmotions.findIndex(
      (emotion) => typeof emotion.intensity0to100 !== "number",
    );

    if (missingIntensityIndex >= 0) {
      nextEmotions[missingIntensityIndex] = {
        ...nextEmotions[missingIntensityIndex],
        intensity0to100: score,
      };
    }
  }

  return nextEmotions;
}

export const looksLikeBodyReactionMessage = looksLikeBodyReaction;
export const looksLikeNoBodyReactionMessage = looksLikeNoBodyReaction;
export const looksLikeBehaviorMessage = looksLikeBehavior;
export const looksLikeConsequenceMessage = looksLikeConsequence;

function syncCbtCaseModel(sessionContext: SessionContext): SessionContext {
  const duplicationReadModel = deriveCaseDuplicationReadModel(sessionContext);

  return applyCaseDuplicationPatch(sessionContext, {
    mainComplaint: duplicationReadModel.mainComplaint,
    recentEpisode: {
      ...duplicationReadModel.recentEpisode,
      bodyReactions: normalizeBodyReactions(duplicationReadModel.recentEpisode.bodyReactions),
    },
    goals: duplicationReadModel.goals,
  });
}

function applyCaseDuplicationPatch(
  sessionContext: SessionContext,
  patch: {
    mainComplaint?: Partial<CaseProblemView>;
    recentEpisode?: Partial<CaseThoughtRecordView>;
    goals?: CaseGoalView[];
  },
): SessionContext {
  let nextSessionContext = sessionContext;

  if (patch.mainComplaint) {
    nextSessionContext = updateProblemInCase(nextSessionContext, {
      ...patch.mainComplaint,
      triggers: patch.mainComplaint.triggers ?? deriveCaseDuplicationReadModel(nextSessionContext).mainComplaint.triggers,
    });
  }

  if (patch.recentEpisode) {
    nextSessionContext = updateThoughtRecordInCase(nextSessionContext, {
      ...patch.recentEpisode,
      bodyReactions: patch.recentEpisode.bodyReactions
        ? normalizeBodyReactions(patch.recentEpisode.bodyReactions)
        : patch.recentEpisode.bodyReactions,
    });
  }

  if (patch.goals) {
    nextSessionContext = replaceGoalsInCase(nextSessionContext, patch.goals);
  }

  return nextSessionContext;
}

export function extractSlotStateUpdate(
  sessionContext: SessionContext,
  message: string,
): SlotState {
  const currentSlotState = sessionContext.runtime.intake.slotState;
  const stage = sessionContext.meta.stage;
  const score = extractScore(message);
  const emotions = extractCanonicalEmotions(message);
  const acceptedThoughts = extractAutomaticThoughts(message).filter(hasThoughtMarker);
  const hasBody = looksLikeBodyReactionMessage(message);
  const hasBehavior = looksLikeBehaviorMessage(message);
  const hasConsequence = looksLikeConsequenceMessage(message);

  const episode = deriveCaseDuplicationReadModel(sessionContext).recentEpisode;

  let next = currentSlotState;

  if ((stage === "EPISODE_SELECTION" || stage === "CBT_SITUATION") && message.trim().length > 0) {
    if (isSlotEmpty(next, "situation")) {
      next = markSlotFilled(next, "situation", "reported");
      next = updateSlot(next, "situation", {
        addRawStatement: { text: message.trim(), kind: "unknown" },
      });
    }
  }

  if (acceptedThoughts.length > 0 && isSlotEmpty(next, "thought")) {
    next = markSlotFilled(next, "thought", "reported");
    for (const thought of acceptedThoughts) {
      next = updateSlot(next, "thought", {
        addRawStatement: { text: thought, kind: "thought-like" },
      });
    }
  }

  if (emotions.length > 0 || (score !== undefined && episode.emotions.length > 0)) {
    if (isSlotEmpty(next, "emotion")) {
      next = markSlotFilled(next, "emotion", "reported");
      for (const name of emotions) {
        next = updateSlot(next, "emotion", {
          addRawStatement: { text: name, kind: "emotion" },
        });
      }
    }
  }

  if (hasBody && isSlotEmpty(next, "body")) {
    next = markSlotFilled(next, "body", "reported");
    const bodyParts = extractBodyReactions(message);
    for (const part of bodyParts) {
      next = updateSlot(next, "body", {
        addRawStatement: { text: part, kind: "state" },
      });
    }
  }

  if (hasBehavior && isSlotEmpty(next, "behavior")) {
    next = markSlotFilled(next, "behavior", "reported");
    next = updateSlot(next, "behavior", {
      addRawStatement: { text: message.trim(), kind: "unknown" },
    });
  }

  if (hasConsequence && isSlotEmpty(next, "consequences")) {
    next = markSlotFilled(next, "consequences", "reported");
    next = updateSlot(next, "consequences", {
      addRawStatement: { text: message.trim(), kind: "unknown" },
    });
  }

  if (message.trim().toLowerCase() === "не замечала" || message.trim().toLowerCase() === "не заметила" ||
      message.trim().toLowerCase() === "nothing" || message.trim().toLowerCase() === "nothing specific") {
    if (isSlotEmpty(next, "body")) {
      next = markSlotFilled(next, "body", "reported");
      next = updateSlot(next, "body", {
        addRawStatement: { text: message.trim(), kind: "unknown" },
      });
    }
  }

  return next;
}

export function extractLocalCbtPatch(
  sessionContext: SessionContext,
  message: string,
  previousPrompt?: string,
): Partial<SessionContext> {
  const stage = sessionContext.meta.stage;
  const lower = message.toLowerCase();
  const score = extractScore(message, previousPrompt);
  const emotions = extractCanonicalEmotions(message);
  const duplicationReadModel = deriveCaseDuplicationReadModel(sessionContext);
  const currentMainComplaint = duplicationReadModel.mainComplaint;
  const currentRecentEpisode = duplicationReadModel.recentEpisode;
  const patch: Partial<SessionContext> = {};

  if (stage === "START") {
    patch.clientName = extractName(message);
    return patch;
  }

  if (stage === "CONSENT_AND_FRAME") {
    return patch;
  }

  if (stage === "CURRENT_STATE") {
    patch.currentState = {
      ...sessionContext.currentState,
      score0to100: score ?? sessionContext.currentState.score0to100,
      mainEmotions:
        emotions.length > 0
          ? Array.from(new Set([...sessionContext.currentState.mainEmotions, ...emotions]))
          : sessionContext.currentState.mainEmotions,
      weekSummary: normalizeSentence(message),
    };
  }

  if (stage === "MAIN_COMPLAINT") {
    return applyCaseDuplicationPatch(sessionContext, {
      mainComplaint: {
        ...currentMainComplaint,
      text: normalizeSentence(message),
      whatWorsens: lower.includes("ухудш") || lower.includes("worse")
        ? normalizeSentence(message)
          : currentMainComplaint.whatWorsens,
      whatHelps: lower.includes("помога") || lower.includes("help")
        ? normalizeSentence(message)
          : currentMainComplaint.whatHelps,
      },
    });
  }

  if (stage === "EPISODE_SELECTION" || stage === "CBT_SITUATION") {
    const timePlacePeople = extractTimePlacePeople(message);
    return applyCaseDuplicationPatch(sessionContext, {
      recentEpisode: {
        ...currentRecentEpisode,
      situation:
          currentRecentEpisode.situation ?? extractSituationCore(message, timePlacePeople),
        timePlacePeople: timePlacePeople ?? currentRecentEpisode.timePlacePeople,
      },
    });
  }

  if (stage === "CBT_THOUGHT") {
    const extractedThoughts = extractAutomaticThoughts(message);
    const acceptedThoughts = extractedThoughts.filter(hasThoughtMarker);
    const nextSessionContext = applyCaseDuplicationPatch(sessionContext, {
      recentEpisode: {
        ...currentRecentEpisode,
        thoughts: acceptedThoughts.length > 0 ? acceptedThoughts : currentRecentEpisode.thoughts,
        emotions: mergeEmotionUpdates(
          currentRecentEpisode.emotions,
          sessionContext.currentState.mainEmotions,
          emotions,
          message,
          previousPrompt,
          score,
        ),
      },
    });

    const normalizedMessage = normalizeSentence(message);
    const shouldStoreRawStatement =
      acceptedThoughts.length === 0 &&
      normalizedMessage.length > 0 &&
      currentRecentEpisode.thoughts.length === 0;
    const existingRawStatements = nextSessionContext.runtime.intake.rawStatements;

    return {
      ...nextSessionContext,
      runtime: {
        ...nextSessionContext.runtime,
        intake: {
          ...nextSessionContext.runtime.intake,
          thoughtInquiryCount:
            acceptedThoughts.length > 0
              ? nextSessionContext.runtime.intake.thoughtInquiryCount
              : nextSessionContext.runtime.intake.thoughtInquiryCount + 1,
          thoughtStatus: acceptedThoughts.length > 0
            ? "reported"
            : nextSessionContext.runtime.intake.thoughtInquiryCount + 1 >= 2
              ? "deferred"
              : "unknown",
          rawStatements: shouldStoreRawStatement
            ? uniqueStrings([...existingRawStatements.map((item) => item.text), normalizedMessage]).map((text) => ({
                text,
                kind: classifyRawThoughtStatement(text),
              }))
            : existingRawStatements,
        },
      },
    };
  }

  if (stage === "CBT_EMOTION") {
    const extractedThoughts = extractAutomaticThoughts(message);
    const acceptedThoughts = extractedThoughts.filter(hasThoughtMarker);
    const unresolvedEmotionNames = currentRecentEpisode.emotions
      .filter((emotion) => typeof emotion.intensity0to100 !== "number")
      .map((emotion) => emotion.name);
    const explicitAssignments = parseEmotionIntensityAssignments(
      message,
      uniqueStrings([
        ...currentRecentEpisode.emotions.map((emotion) => emotion.name),
        ...sessionContext.currentState.mainEmotions,
      ]),
      previousPrompt,
    );
    const scores = extractAllScores(message, previousPrompt);
    const needsEmotionClarification =
      explicitAssignments.length === 0 &&
      emotions.length === 0 &&
      scores.length === 1 &&
      unresolvedEmotionNames.length > 1;
    const nextSessionContext = applyCaseDuplicationPatch(sessionContext, {
      recentEpisode: {
        ...currentRecentEpisode,
        thoughts:
          currentRecentEpisode.thoughts.length === 0 && acceptedThoughts.length > 0
            ? acceptedThoughts
            : currentRecentEpisode.thoughts,
        emotions: mergeEmotionUpdates(
          currentRecentEpisode.emotions,
          sessionContext.currentState.mainEmotions,
          emotions,
          message,
          previousPrompt,
          score,
        ),
      },
    });

    if (needsEmotionClarification) {
      return {
        ...nextSessionContext,
        runtime: {
          ...nextSessionContext.runtime,
          intake: {
            ...nextSessionContext.runtime.intake,
            emotionClarificationNeeded: true,
          },
        },
      };
    }

    if (explicitAssignments.length > 0 || emotions.length > 0) {
      const clarifiedContext = {
        ...nextSessionContext,
        runtime: {
          ...nextSessionContext.runtime,
          intake: {
            ...nextSessionContext.runtime.intake,
            emotionClarificationNeeded: false,
          },
        },
      };

      if (acceptedThoughts.length === 0) {
        return clarifiedContext;
      }

      return {
        ...clarifiedContext,
        runtime: {
          ...clarifiedContext.runtime,
          intake: {
            ...clarifiedContext.runtime.intake,
            thoughtStatus: "reported",
          },
        },
      };
    }

    if (acceptedThoughts.length === 0) {
      return nextSessionContext;
    }

    return {
      ...nextSessionContext,
      runtime: {
        ...nextSessionContext.runtime,
        intake: {
          ...nextSessionContext.runtime.intake,
          thoughtStatus: "reported",
        },
      },
    };
  }

  if (stage === "CBT_BODY") {
    const hasBodyContent = looksLikeBodyReactionMessage(message);
    const hasExplicitNoBodyContent = looksLikeNoBodyReactionMessage(message);
    return applyCaseDuplicationPatch(sessionContext, {
      recentEpisode: {
        ...currentRecentEpisode,
        emotions: mergeEmotionUpdates(
          currentRecentEpisode.emotions,
          sessionContext.currentState.mainEmotions,
          emotions,
          message,
          previousPrompt,
          score,
        ),
        bodyReactions: (hasBodyContent || hasExplicitNoBodyContent)
          ? extractBodyReactions(message)
          : currentRecentEpisode.bodyReactions,
      },
    });
  }

  if (stage === "CBT_BEHAVIOR") {
    if (
      !currentRecentEpisode.bodyReactions.length &&
      looksLikeBodyReactionMessage(message) &&
      !looksLikeBehaviorMessage(message)
    ) {
      return applyCaseDuplicationPatch(sessionContext, {
        recentEpisode: {
          ...currentRecentEpisode,
          bodyReactions: extractBodyReactions(message),
        },
      });
    }

    return applyCaseDuplicationPatch(sessionContext, {
      recentEpisode: {
        ...currentRecentEpisode,
      behavior: normalizeSentence(message),
      avoidance:
        lower.includes("избег") || lower.includes("уш") || lower.includes("avoid")
          ? normalizeSentence(message)
          : currentRecentEpisode.avoidance,
      },
    });
  }

  if (stage === "CBT_CONSEQUENCES") {
    if (
      !currentRecentEpisode.behavior &&
      looksLikeBehaviorMessage(message) &&
      !looksLikeConsequenceMessage(message)
    ) {
      return applyCaseDuplicationPatch(sessionContext, {
        recentEpisode: {
          ...currentRecentEpisode,
          behavior: normalizeSentence(message),
        },
      });
    }

    return applyCaseDuplicationPatch(sessionContext, {
      recentEpisode: {
        ...currentRecentEpisode,
      shortTermConsequences: normalizeSentence(message),
      longTermConsequences: normalizeSentence(message),
      },
    });
  }

  if (stage === "RISK_SCREENING") {
    const riskPatch = updateRisksFromMessage(sessionContext, message);
    patch.risks = {
      ...riskPatch,
      medication: riskPatch.medication,
    };
  }

  if (stage === "GOALS") {
    return applyCaseDuplicationPatch(sessionContext, {
      goals: [{ rawText: normalizeSentence(message) }],
    });
  }

  if (stage === "EXPECTATIONS") {
    patch.expectations = {
      ...sessionContext.expectations,
      fromTherapy: normalizeSentence(message),
    };
  }

  if (stage === "AGENDA") {
    patch.agendaItems = message
      .split(/[,.!?\n]/)
      .map((item) => item.trim())
      .filter(Boolean);
  }

  return patch;
}

function mergeEmotionCollections(
  base: CaseThoughtRecordView["emotions"],
  incoming: CaseThoughtRecordView["emotions"],
  sourceMessage?: string,
) {
  const next = [...base];
  const lowerMessage = sourceMessage?.toLowerCase();

  for (const emotion of incoming) {
    const existingIndex = next.findIndex((item) => sameEmotionName(item.name, emotion.name));
    if (existingIndex >= 0) {
      next[existingIndex] = {
        ...next[existingIndex],
        ...emotion,
        intensity0to100: emotion.intensity0to100 ?? next[existingIndex].intensity0to100,
      };
      continue;
    }

    if (lowerMessage && !lowerMessage.includes(emotion.name.toLowerCase())) {
      continue;
    }

    next.push(emotion);
  }

  return next;
}

function preferExistingStringArray(base: string[], incoming: string[]) {
  return base.length > 0 ? base : incoming;
}

function normalizeComparableText(value: string | undefined) {
  return normalizeSentence(value ?? "").toLowerCase();
}

function isSituationLikeThought(
  thought: string,
  recentEpisode: Pick<CaseThoughtRecordView, "situation" | "timePlacePeople">,
) {
  const normalizedThought = normalizeComparableText(thought);
  if (!normalizedThought) {
    return false;
  }

  const normalizedSituation = normalizeComparableText(recentEpisode.situation);
  if (normalizedSituation && (
    normalizedThought === normalizedSituation ||
    normalizedThought.includes(normalizedSituation) ||
    normalizedSituation.includes(normalizedThought)
  )) {
    return true;
  }

  const fragments = (recentEpisode.timePlacePeople ?? "")
    .split(",")
    .map((item) => normalizeComparableText(item))
    .filter(Boolean);

  return fragments.length > 0 && fragments.every((fragment) => normalizedThought.includes(fragment));
}

function selectThoughtsForMerge(
  base: CaseThoughtRecordView,
  incoming: CaseThoughtRecordView,
  sourceStage: SessionContext["meta"]["stage"],
) {
  const sanitize = (thoughts: string[], recentEpisode: CaseThoughtRecordView) =>
    sanitizeAutomaticThoughts(thoughts, recentEpisode.emotions.map((item) => item.name))
      .filter((thought) => !isSituationLikeThought(thought, recentEpisode));

  const cleanBase = sanitize(base.thoughts, base);
  const cleanIncoming = sanitize(incoming.thoughts, incoming);

  if (sourceStage === "CBT_THOUGHT") {
    if (cleanBase.length > 0) {
      return cleanBase;
    }

    if (cleanIncoming.length > 0) {
      return cleanIncoming;
    }
  }

  if (cleanBase.length > 0) {
    return cleanBase;
  }

  if (cleanIncoming.length > 0) {
    return cleanIncoming;
  }

  return preferExistingStringArray(base.thoughts, incoming.thoughts);
}

function mergeRecentEpisodeFields(
  base: CaseThoughtRecordView,
  incoming: CaseThoughtRecordView,
  sourceMessage: string,
  sourceStage: SessionContext["meta"]["stage"],
) {
  const allowBodyFromAi =
    sourceStage === "CBT_BODY" ||
    sourceStage === "CBT_BEHAVIOR" ||
    looksLikeBodyReactionMessage(sourceMessage);
  const allowBehaviorFromAi =
    sourceStage === "CBT_BEHAVIOR" ||
    sourceStage === "CBT_CONSEQUENCES" ||
    looksLikeBehaviorMessage(sourceMessage);
  const allowConsequencesFromAi =
    sourceStage === "CBT_CONSEQUENCES" || looksLikeConsequenceMessage(sourceMessage);

  return {
    ...incoming,
    situation: base.situation ?? incoming.situation,
    timePlacePeople: base.timePlacePeople ?? incoming.timePlacePeople,
    thoughts: selectThoughtsForMerge(base, incoming, sourceStage),
    bodyReactions: allowBodyFromAi
      ? uniqueStrings([...base.bodyReactions, ...incoming.bodyReactions])
      : base.bodyReactions,
    behavior: allowBehaviorFromAi ? base.behavior ?? incoming.behavior : base.behavior,
    shortTermConsequences: allowConsequencesFromAi
      ? base.shortTermConsequences ?? incoming.shortTermConsequences
      : base.shortTermConsequences,
    longTermConsequences: allowConsequencesFromAi
      ? base.longTermConsequences ?? incoming.longTermConsequences
      : base.longTermConsequences,
    emotions: mergeEmotionCollections(base.emotions, incoming.emotions, sourceMessage),
  };
}

function mergeRiskAnswer(
  base: SessionContext["risks"]["suicidalThoughts"],
  incoming: SessionContext["risks"]["suicidalThoughts"],
) {
  if (incoming === "yes" || incoming === "no") {
    return incoming;
  }

  if (base === "yes" || base === "no") {
    return base;
  }

  return incoming ?? base;
}

function mergeRiskFields(
  base: SessionContext["risks"],
  incoming: SessionContext["risks"],
) {
  return {
    suicidalThoughts: mergeRiskAnswer(base.suicidalThoughts, incoming.suicidalThoughts),
    selfHarm: mergeRiskAnswer(base.selfHarm, incoming.selfHarm),
    dangerToOthers: mergeRiskAnswer(base.dangerToOthers, incoming.dangerToOthers),
    alcoholOrDrugs: mergeRiskAnswer(base.alcoholOrDrugs, incoming.alcoholOrDrugs),
    medication: mergeRiskAnswer(base.medication, incoming.medication),
    crisisNotes: incoming.crisisNotes ?? base.crisisNotes,
  };
}

function buildTrustedMainEmotions(
  recentEpisode: { emotions: Array<{ name: string }> },
  fallbackMainEmotions: string[],
) {
  const episodeEmotionNames = recentEpisode.emotions
    .map((emotion) => emotion.name.trim())
    .filter(Boolean);

  if (episodeEmotionNames.length > 0) {
    return uniqueStrings(episodeEmotionNames);
  }

  return uniqueStrings(fallbackMainEmotions);
}

export function syncCbtMainEmotions(sessionContext: SessionContext): SessionContext {
  const duplicationReadModel = deriveCaseDuplicationReadModel(sessionContext);
  const mergedNames = buildTrustedMainEmotions(
    duplicationReadModel.recentEpisode,
    sessionContext.currentState.mainEmotions,
  );

  if (mergedNames.join("|") === sessionContext.currentState.mainEmotions.join("|")) {
    return syncCbtCaseModel(sessionContext);
  }

  return syncCbtCaseModel({
    ...sessionContext,
    currentState: {
      ...sessionContext.currentState,
      mainEmotions: mergedNames,
    },
  });
}

export function mergeAiIntoCbtContext(
  localContext: SessionContext,
  aiContext: SessionContext,
  message: string,
  stage: SessionContext["meta"]["stage"],
) {
  const localDuplicationReadModel = deriveCaseDuplicationReadModel(localContext);
  const aiDuplicationReadModel = deriveCaseDuplicationReadModel(aiContext);
  const mergedRecentEpisode = mergeRecentEpisodeFields(
    localDuplicationReadModel.recentEpisode,
    aiDuplicationReadModel.recentEpisode,
    message,
    stage,
  );
  const mergedSessionContext = {
    ...aiContext,
    currentState: {
      ...aiContext.currentState,
      mainEmotions: buildTrustedMainEmotions(
        mergedRecentEpisode,
        localContext.currentState.mainEmotions,
      ),
    },
    risks: mergeRiskFields(localContext.risks, aiContext.risks),
  };

  return syncCbtMainEmotions(applyCaseDuplicationPatch(mergedSessionContext, {
    mainComplaint: aiDuplicationReadModel.mainComplaint,
    recentEpisode: mergedRecentEpisode,
    goals:
      aiDuplicationReadModel.goals.length > 0
        ? aiDuplicationReadModel.goals
        : localDuplicationReadModel.goals,
  }));
}

function isClarificationNote(note: string) {
  const normalized = note.trim().toLowerCase();
  if (!normalized) {
    return false;
  }

  const operationalPrefixes = [
    "updated ",
    "обнов",
    "based on client",
    "based on the client",
    "client reports",
    "client said",
    "клиент сообщил",
    "клиент отметил",
  ];

  if (operationalPrefixes.some((prefix) => normalized.startsWith(prefix))) {
    return false;
  }

  const clarificationMarkers = [
    "clarify",
    "unclear",
    "missing",
    "not provided",
    "not specified",
    "need to assess",
    "need to clarify",
    "needs clarification",
    "уточ",
    "неяс",
    "не указ",
    "не сообщ",
    "не опис",
    "не оцен",
    "требует уточ",
  ];

  return clarificationMarkers.some((marker) => normalized.includes(marker));
}

export function collectCbtClarificationNotes(notes: string[] | undefined) {
  if (!Array.isArray(notes)) {
    return [];
  }

  return uniqueStrings(notes.filter(isClarificationNote));
}

export function pruneResolvedCbtClarificationNotes(sessionContext: SessionContext) {
  const duplicationReadModel = deriveCaseDuplicationReadModel(sessionContext);
  const hasThoughtContent =
    duplicationReadModel.recentEpisode.thoughts.length > 0 ||
    typeof duplicationReadModel.recentEpisode.meaning === "string" &&
      duplicationReadModel.recentEpisode.meaning.trim().length > 0;
  const hasEmotionIntensity = duplicationReadModel.recentEpisode.emotions.some(
    (emotion) =>
      typeof emotion.intensity0to100 === "number" &&
      Number.isFinite(emotion.intensity0to100),
  );
  return sessionContext.unclearPoints.filter((note) => {
    const lower = note.toLowerCase();

    if (
      duplicationReadModel.recentEpisode.bodyReactions.length > 0 &&
      (
        lower.includes("телес") ||
        lower.includes("ощущен") ||
        lower.includes("физичес") ||
        lower.includes("body reaction") ||
        lower.includes("body sensation") ||
        lower.includes("physical sensation")
      )
    ) {
      return false;
    }

    if (
      duplicationReadModel.recentEpisode.emotions.length > 0 &&
      (lower.includes("эмоц") || lower.includes("emotion"))
    ) {
      return false;
    }

    if (
      hasEmotionIntensity &&
      (lower.includes("интенсив") || lower.includes("intensity"))
    ) {
      return false;
    }

    if (
      hasThoughtContent &&
      (
        lower.includes("мысл") ||
        lower.includes("автоматичес") ||
        lower.includes("thought") ||
        lower.includes("automatic thought")
      )
    ) {
      return false;
    }

    return true;
  });
}







