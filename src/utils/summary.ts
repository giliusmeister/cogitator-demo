import type { SessionContext } from "../cbt/sessionContext";
import { createEmptyCbtCaseV3 } from "../cbt/caseModelV3";
import { deriveCaseReportReadModel } from "../cbt/caseReadModel";
import { deriveCaseDuplicationReadModel } from "../cbt/caseModelV3Runtime";
import type { UiLanguage } from "../i18n/ui";
import { sanitizeAutomaticThoughtCandidate, sanitizeAutomaticThoughts } from "./thoughtSanitizer";

function formatList(items: string[], language: UiLanguage): string {
  return items.length > 0
    ? items.map((item) => `- ${item}`).join("\n")
    : language === "en"
      ? "- no data"
      : "- нет данных";
}

function formatUsefulness(value: string | undefined, language: UiLanguage, noData: string) {
  if (!value) {
    return noData;
  }

  if (language === "en") {
    if (value === "helps") return "helps";
    if (value === "mixed") return "partly helps";
    if (value === "neutral") return "feels mostly neutral";
    if (value === "hinders") return "mostly gets in the way";
    return value;
  }

  if (value === "helps") return "помогает";
  if (value === "mixed") return "частично помогает";
  if (value === "neutral") return "скорее нейтральна";
  if (value === "hinders") return "в основном мешает";
  return value;
}

function sameEmotionName(left: string, right: string) {
  return left.trim().toLowerCase() === right.trim().toLowerCase();
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function uniqueStrings(values: string[]) {
  return Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)));
}

function getNormalizedCaseDataV3(context: SessionContext) {
  const rawCase = context.caseDataV3;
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

function parseSituationDimensions(
  timePlacePeople: string | undefined,
  language: UiLanguage,
) {
  const noData = language === "en" ? "no data" : "нет данных";
  if (!timePlacePeople) {
    return { who: noData, when: noData, where: noData };
  }

  const fragments = timePlacePeople.split(",").map((item) => item.trim()).filter(Boolean);
  const lowerFragments = fragments.map((item) => item.toLowerCase());
  const whoIndex = lowerFragments.findIndex((item) => /^(с|со)\s+|^with\s+/.test(item));
  const whereIndex = lowerFragments.findIndex((item) => /^(в|на)\s+|^at\s+|^in\s+/.test(item));
  const whenIndex = lowerFragments.findIndex((item) =>
    /сегодня|вчера|завтра|сейчас|утром|днем|вечером|ночью|понедельник|вторник|среду|четверг|пятницу|субботу|воскресенье|today|yesterday|tomorrow|morning|evening|monday|tuesday|wednesday|thursday|friday|saturday|sunday/.test(item),
  );

  return {
    who: whoIndex >= 0 ? fragments[whoIndex] : noData,
    when: whenIndex >= 0 ? fragments[whenIndex] : noData,
    where: whereIndex >= 0 ? fragments[whereIndex] : noData,
  };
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

function normalizeRecoveredScore(score: number, sourceText: string) {
  if (score <= 10 && usesTenPointScale(sourceText)) {
    return score * 10;
  }

  return score;
}

function parseIntensityFromText(
  text: string,
  emotionNames: string[],
): Array<{ name: string; intensity0to100: number }> {
  const result: Array<{ name: string; intensity0to100: number }> = [];

  for (const emotionName of emotionNames) {
    const escaped = escapeRegExp(emotionName);
    const forwardPattern = new RegExp(
      `${escaped}[^\\d]{0,18}(100|[1-9]?\\d)(?:\\s*(?:\\/|из)\\s*100)?`,
      "i",
    );
    const backwardPattern = new RegExp(
      `(100|[1-9]?\\d)(?:\\s*(?:\\/|из)\\s*100)?[^\\p{L}\\p{N}]{0,8}${escaped}`,
      "iu",
    );
    const match = text.match(forwardPattern) ?? text.match(backwardPattern);
    if (!match) {
      continue;
    }

    const intensity = Number(match[1]);
    if (!Number.isFinite(intensity) || intensity < 0 || intensity > 100) {
      continue;
    }

    result.push({ name: emotionName, intensity0to100: normalizeRecoveredScore(intensity, text) });
  }

  return result;
}

interface SummaryEvaluationEntry {
  thought: string;
  beliefBefore0to100?: number;
  evidenceFor: string[];
  evidenceAgainst: string[];
  alternativeExplanations: string[];
  distancingResponse?: string;
  usefulness?: string;
  cognitiveDistortions: string[];
  adaptiveThought?: string;
  adaptiveThoughtSourceText?: string;
  beliefAdaptive0to100?: number;
  beliefAfter0to100?: number;
  emotionShift: Array<{ name: string; before0to100?: number; after0to100?: number }>;
}

interface SummaryBeliefWorkEntry {
  sourceThought: string;
  downwardArrowSteps: Array<{ question: string; answer: string }>;
  beliefText?: string;
  beliefType?: string;
  confidenceBefore?: number;
  evidenceFor: string[];
  evidenceAgainst: string[];
  alternativeExplanations: string[];
  advantages: string[];
  disadvantages: string[];
  adaptiveBeliefText?: string;
  adaptiveBeliefSourceText?: string;
  adaptiveBeliefConfidence0to100?: number;
  confidenceAfter?: number;
  homework?: string;
  homeworkSourceText?: string;
}

function buildSummaryEvaluationEntries(context: SessionContext, noData: string): SummaryEvaluationEntry[] {
  const readModel = deriveCaseReportReadModel(context);

  return readModel.reviews.map((review) => ({
    thought: review.thoughtText ?? noData,
    beliefBefore0to100: review.beliefOriginalBefore,
    evidenceFor: review.evidenceFor ?? [],
    evidenceAgainst: review.evidenceAgainst ?? [],
    alternativeExplanations: review.alternativeExplanations ?? [],
    distancingResponse: review.distancingAnswer,
    usefulness: review.usefulness,
    cognitiveDistortions: [],
    adaptiveThought: review.adaptiveThoughtText,
    adaptiveThoughtSourceText: review.adaptiveThoughtSourceText,
    beliefAdaptive0to100: review.adaptiveBelief0to100,
    beliefAfter0to100: review.beliefOriginalAfter,
    emotionShift: (review.emotionShift ?? []).map((item) => ({
      name: item.emotion,
      before0to100: item.before0to100,
      after0to100: item.after0to100,
    })),
  }));
}

function buildSummaryBeliefWorkEntries(context: SessionContext, noData: string): SummaryBeliefWorkEntry[] {
  const readModel = deriveCaseReportReadModel(context);

  return readModel.beliefReviews.map((review) => ({
    sourceThought: review.sourceThoughtText ?? noData,
    downwardArrowSteps: review.downwardArrowSteps ?? [],
    beliefText: review.beliefText,
    beliefType: review.beliefType,
    confidenceBefore: review.confidenceBefore,
    evidenceFor: review.evidenceFor ?? [],
    evidenceAgainst: review.evidenceAgainst ?? [],
    alternativeExplanations: review.alternativeExplanations ?? [],
    advantages: review.advantages ?? [],
    disadvantages: review.disadvantages ?? [],
    adaptiveBeliefText: review.adaptiveBeliefText,
    adaptiveBeliefSourceText: review.adaptiveBeliefSourceText,
    adaptiveBeliefConfidence0to100: review.adaptiveBeliefConfidence0to100,
    confidenceAfter: review.confidenceAfter,
    homework: review.homework,
    homeworkSourceText: review.homeworkSourceText,
  }));
}

function formatTruncationNote(
  finalText: string | undefined,
  sourceText: string | undefined,
  language: UiLanguage,
) {
  if (!finalText || !sourceText || finalText === sourceText) {
    return undefined;
  }

  return language === "en"
    ? `automatically extracted from a longer answer: ${sourceText}`
    : `автоматически выделено из более длинного ответа: ${sourceText}`;
}

function formatOptionalLabeledLine(
  labelEn: string,
  labelRu: string,
  finalText: string | undefined,
  sourceText: string | undefined,
  language: UiLanguage,
) {
  const note = formatTruncationNote(finalText, sourceText, language);
  if (!note) {
    return "";
  }

  return language === "en"
    ? `\n- ${labelEn}: ${note}`
    : `\n- ${labelRu}: ${note}`;
}

export function repairSessionContextForSummary(context: SessionContext): SessionContext {
  const normalizedCaseDataV3 = getNormalizedCaseDataV3(context);
  const normalizedContext: SessionContext = {
    ...context,
    caseDataV3: normalizedCaseDataV3,
  };
  const duplicationReadModel = deriveCaseDuplicationReadModel(normalizedContext);
  const recentEpisode = duplicationReadModel.recentEpisode;
  const normalizedThoughtRecord = {
    ...recentEpisode,
    thoughts: recentEpisode.thoughts ?? [],
    emotions: recentEpisode.emotions ?? [],
    bodyReactions: recentEpisode.bodyReactions ?? [],
    safetyBehaviors: recentEpisode.safetyBehaviors ?? [],
  };
  const candidateNames = uniqueStrings([
    ...normalizedThoughtRecord.emotions.map((emotion) => emotion.name),
    ...normalizedContext.currentState.mainEmotions,
  ]);

  if (candidateNames.length === 0) {
    return normalizedContext;
  }

  const hasMissingIntensity =
    normalizedThoughtRecord.emotions.length === 0 ||
    normalizedThoughtRecord.emotions.some((emotion) => typeof emotion.intensity0to100 !== "number");

  if (!hasMissingIntensity) {
    return normalizedContext;
  }

  const sourceText = normalizedContext.unclearPoints.join("\n");
  const recovered = parseIntensityFromText(sourceText, candidateNames);
  if (recovered.length === 0) {
    return normalizedContext;
  }

  const nextEmotions = [...normalizedThoughtRecord.emotions];

  for (const item of recovered) {
    const existingIndex = nextEmotions.findIndex((emotion) => sameEmotionName(emotion.name, item.name));
    if (existingIndex >= 0) {
      nextEmotions[existingIndex] = {
        ...nextEmotions[existingIndex],
        intensity0to100: nextEmotions[existingIndex].intensity0to100 ?? item.intensity0to100,
      };
      continue;
    }

    nextEmotions.push(item);
  }

  return {
    ...normalizedContext,
    caseDataV3: {
      ...normalizedContext.caseDataV3,
      thoughtRecords: normalizedContext.caseDataV3.thoughtRecords.length > 0
        ? normalizedContext.caseDataV3.thoughtRecords.map((record, index) => index === 0
          ? {
              ...record,
              emotions: nextEmotions.map((item, emotionIndex) => ({
                id: record.emotions[emotionIndex]?.id ?? `EM${emotionIndex + 1}`,
                emotion: item.name,
                value0to100: item.intensity0to100,
              })),
            }
          : record)
        : [{
            id: "TR1",
            sessionId: normalizedContext.caseDataV3.sessions[0]?.id ?? "S1",
            problemId: normalizedContext.caseDataV3.problems[0]?.id,
            thoughts: normalizedThoughtRecord.thoughts.map((text, index) => ({
              id: `AT${index + 1}`,
              text,
            })),
            emotions: nextEmotions.map((item, emotionIndex) => ({
              id: `EM${emotionIndex + 1}`,
              emotion: item.name,
              value0to100: item.intensity0to100,
            })),
            bodyReactions: normalizedThoughtRecord.bodyReactions,
            behavior: normalizedThoughtRecord.behavior,
            avoidance: normalizedThoughtRecord.avoidance,
            safetyBehaviors: normalizedThoughtRecord.safetyBehaviors ?? [],
            shortTermConsequences: normalizedThoughtRecord.shortTermConsequences,
            longTermConsequences: normalizedThoughtRecord.longTermConsequences,
            situation: normalizedThoughtRecord.situation,
            timePlacePeople: normalizedThoughtRecord.timePlacePeople,
          }],
    },
  };
}

export function hasSummaryRepairChanges(original: SessionContext, repaired: SessionContext) {
  return JSON.stringify(deriveCaseDuplicationReadModel(original).recentEpisode.emotions)
    !== JSON.stringify(deriveCaseDuplicationReadModel(repaired).recentEpisode.emotions);
}

export function formatRepairedEmotionPreview(context: SessionContext, language: UiLanguage) {
  const repaired = repairSessionContextForSummary(context);
  const { recentEpisode } = deriveCaseDuplicationReadModel(repaired);
  if (recentEpisode.emotions.length === 0) {
    return language === "en" ? "No repaired emotions." : "Восстановленных эмоций нет.";
  }

  return recentEpisode.emotions
    .map((item) => item.intensity0to100 !== undefined ? `${item.name} (${item.intensity0to100}/100)` : item.name)
    .join(", ");
}

function buildEvaluationSection(
  evaluationEntries: SummaryEvaluationEntry[],
  language: UiLanguage,
  noData: string,
) {
  const formatEmotionShiftText = (
    shift: Array<{ name: string; before0to100?: number; after0to100?: number }>,
  ) => shift.length > 0
    ? shift.map((item) => `${item.name}: ${item.before0to100 ?? "?"} -> ${item.after0to100 ?? "?"}`).join(", ")
    : noData;

  return evaluationEntries
    .map((entry, index) => {
      const adaptiveThoughtNote = formatOptionalLabeledLine(
        "note",
        "пометка",
        entry.adaptiveThought,
        entry.adaptiveThoughtSourceText,
        language,
      );

      return language === "en"
      ? `### Thought ${index + 1}
- selected thought: ${entry.thought}
- belief before: ${entry.beliefBefore0to100 ?? noData}
- evidence for:
${formatList(entry.evidenceFor, language)}
- evidence against:
${formatList(entry.evidenceAgainst, language)}
- alternative explanations:
${formatList(entry.alternativeExplanations, language)}
- distancing response: ${entry.distancingResponse ?? noData}
- usefulness: ${formatUsefulness(entry.usefulness, language, noData)}
- balanced thought: ${entry.adaptiveThought ?? noData}
${adaptiveThoughtNote}
- belief in balanced thought: ${entry.beliefAdaptive0to100 ?? noData}
- belief in original thought after reappraisal: ${entry.beliefAfter0to100 ?? noData}
- emotion shift: ${formatEmotionShiftText(entry.emotionShift)}`
      : `### Мысль ${index + 1}
- выбранная мысль: ${entry.thought}
- доверие до: ${entry.beliefBefore0to100 ?? noData}
- доказательства за:
${formatList(entry.evidenceFor, language)}
- доказательства против:
${formatList(entry.evidenceAgainst, language)}
- альтернативные объяснения:
${formatList(entry.alternativeExplanations, language)}
- что бы сказал другому человеку: ${entry.distancingResponse ?? noData}
- полезность мысли: ${formatUsefulness(entry.usefulness, language, noData)}
- более сбалансированная мысль: ${entry.adaptiveThought ?? noData}
${adaptiveThoughtNote}
- доверие к новой мысли: ${entry.beliefAdaptive0to100 ?? noData}
- доверие к исходной мысли после разбора: ${entry.beliefAfter0to100 ?? noData}
- изменение эмоций: ${formatEmotionShiftText(entry.emotionShift)}`;
    })
    .join("\n\n");
}

function formatBeliefType(value: string | undefined, language: UiLanguage, noData: string) {
  if (!value) {
    return noData;
  }

  if (language === "en") {
    return value === "core" ? "core" : "intermediate";
  }

  return value === "core" ? "глубинное" : "промежуточное";
}

function buildBeliefWorkSection(
  beliefEntries: SummaryBeliefWorkEntry[],
  language: UiLanguage,
  noData: string,
) {
  const formatArrowSteps = (steps: Array<{ question: string; answer: string }>) =>
    steps.length > 0
      ? steps.map((step) => `  - ${step.question} ${step.answer}`).join("\n")
      : `  - ${noData}`;

  return beliefEntries
    .map((entry, index) => {
      const adaptiveBeliefNote = formatOptionalLabeledLine(
        "note",
        "пометка",
        entry.adaptiveBeliefText,
        entry.adaptiveBeliefSourceText,
        language,
      );
      const homeworkNote = formatOptionalLabeledLine(
        "homework note",
        "пометка к домашнему заданию",
        entry.homework,
        entry.homeworkSourceText,
        language,
      );

      return language === "en"
      ? `### Belief ${index + 1}
- source thought: ${entry.sourceThought}
- downward arrow:
${formatArrowSteps(entry.downwardArrowSteps)}
- belief: ${entry.beliefText ?? noData}
- type: ${formatBeliefType(entry.beliefType, language, noData)}
- confidence before: ${entry.confidenceBefore ?? noData}
- evidence for:
${formatList(entry.evidenceFor, language)}
- evidence against:
${formatList(entry.evidenceAgainst, language)}
- alternative explanations:
${formatList(entry.alternativeExplanations, language)}
- what keeping it leads to:
${formatList(entry.advantages, language)}
- what changing it may bring:
${formatList(entry.disadvantages, language)}
- adaptive belief: ${entry.adaptiveBeliefText ?? noData}
${adaptiveBeliefNote}
- confidence in adaptive belief: ${entry.adaptiveBeliefConfidence0to100 ?? noData}
- confidence in old belief after work: ${entry.confidenceAfter ?? noData}
- homework: ${entry.homework ?? noData}
${homeworkNote}`
      : `### Убеждение ${index + 1}
- исходная мысль: ${entry.sourceThought}
- стрелка вниз:
${formatArrowSteps(entry.downwardArrowSteps)}
- убеждение: ${entry.beliefText ?? noData}
- тип: ${formatBeliefType(entry.beliefType, language, noData)}
- доверие до: ${entry.confidenceBefore ?? noData}
- доказательства за:
${formatList(entry.evidenceFor, language)}
- доказательства против:
${formatList(entry.evidenceAgainst, language)}
- альтернативные объяснения:
${formatList(entry.alternativeExplanations, language)}
- к чему ведет сохранение:
${formatList(entry.advantages, language)}
- что может дать изменение:
${formatList(entry.disadvantages, language)}
- новое убеждение: ${entry.adaptiveBeliefText ?? noData}
${adaptiveBeliefNote}
- доверие к новому убеждению: ${entry.adaptiveBeliefConfidence0to100 ?? noData}
- доверие к старому убеждению после работы: ${entry.confidenceAfter ?? noData}
- домашнее задание: ${entry.homework ?? noData}
${homeworkNote}`;
    })
    .join("\n\n");
}

export function buildTherapistSummary(context: SessionContext, language: UiLanguage): string {
  const repairedContext = repairSessionContextForSummary(context);
  const readModel = deriveCaseReportReadModel(repairedContext);
  const noData = language === "en" ? "no data" : "нет данных";
  const episodeEmotions = readModel.emotions.length > 0
    ? readModel.emotions.map((item) => item.value0to100 !== undefined ? `${item.emotion} (${item.value0to100}/100)` : item.emotion).join(", ")
    : noData;
  const bodyText = readModel.bodyReactions.join(", ") || noData;
  const copingText = (readModel.avoidance ?? readModel.safetyBehaviors.join(", ")) || noData;
  const situationText = readModel.situation ?? readModel.problemText ?? noData;
  const situationDimensions = parseSituationDimensions(readModel.timePlacePeople, language);
  const behaviorText = readModel.behavior ?? noData;
  const stateChangeText = readModel.shortTermConsequences ?? readModel.longTermConsequences ?? noData;
  const primaryThought = readModel.thoughts[0]?.text ?? noData;
  const duplicationReadModel = deriveCaseDuplicationReadModel(repairedContext);
  const additionalThoughtsText = readModel.thoughts.length > 1
    ? readModel.thoughts.slice(1).map((item) => item.text).join(", ")
    : duplicationReadModel.recentEpisode.meaning ?? noData;
  const evaluationEntries = buildSummaryEvaluationEntries(repairedContext, noData);
  const beliefWorkEntries = buildSummaryBeliefWorkEntries(repairedContext, noData);
  const hasEvaluationData = evaluationEntries.length > 0;
  const hasBeliefWorkData = beliefWorkEntries.length > 0;
  const evaluationSection = buildEvaluationSection(evaluationEntries, language, noData);
  const beliefWorkSection = buildBeliefWorkSection(beliefWorkEntries, language, noData);

  if (language === "en") {
    return `# CBT Case Report

## 1. Thought record

### Situation
- who: ${situationDimensions.who}
- what: ${situationText}
- when: ${situationDimensions.when}
- where: ${situationDimensions.where}

### Feelings
- a. what did you feel: ${episodeEmotions}
- b. rate each feeling (0-100%): ${episodeEmotions}

### Automatic thoughts / images
- a. what appeared in consciousness right before the feeling: ${primaryThought}
- b. any other thoughts or images: ${additionalThoughtsText}

### Behavior
- what I did after: ${behaviorText}
- how I tried to cope with the feeling: ${copingText}
- what I did or did not do / say: ${behaviorText}

### Body reaction
- body sensations: ${bodyText}
- change in condition: ${stateChangeText}
${hasEvaluationData ? `
## 2. Automatic thought evaluation
${evaluationSection}
` : ""}${hasBeliefWorkData ? `
## 3. Belief work
${beliefWorkSection}
` : ""}## Clarifications
${formatList(repairedContext.unclearPoints, language)}`;
  }

  return `# Отчет по случаю КПТ

## 1. Протокол мыслей

### Ситуация
- с кем: ${situationDimensions.who}
- что: ${situationText}
- когда: ${situationDimensions.when}
- где: ${situationDimensions.where}

### Чувства
- а. Что вы чувствовали: ${episodeEmotions}
- б. Оцените каждое чувство (0-100%): ${episodeEmotions}

### Автоматические мысли / образы
- а. Что возникло в сознании непосредственно перед чувством: ${primaryThought}
- б. Другие мысли / образы: ${additionalThoughtsText}

### Поведение
- что я сделал после: ${behaviorText}
- как попытался справиться с чувством: ${copingText}
- что делал / не делал / говорил: ${behaviorText}

### Телесная реакция
- ощущения в теле: ${bodyText}
- как изменилось самочувствие: ${stateChangeText}
${hasEvaluationData ? `
## 2. Оценка автоматической мысли
${evaluationSection}
` : ""}${hasBeliefWorkData ? `
## 3. Работа с убеждениями
${beliefWorkSection}
` : ""}## Что еще уточнить
${formatList(repairedContext.unclearPoints, language)}`;
}

export function buildCognitiveEvaluationSummary(context: SessionContext, language: UiLanguage): string {
  const repairedContext = repairSessionContextForSummary(context);
  const readModel = deriveCaseReportReadModel(repairedContext);
  const noData = language === "en" ? "no data" : "нет данных";
  const duplicationReadModel = deriveCaseDuplicationReadModel(repairedContext);
  const emotionNames = [
    ...duplicationReadModel.recentEpisode.emotions.map((item) => item.name),
    ...repairedContext.currentState.mainEmotions,
  ];
  const evaluationEntries = buildSummaryEvaluationEntries(repairedContext, noData).map((entry) => ({
    ...entry,
    thought: sanitizeAutomaticThoughtCandidate(entry.thought, emotionNames) || noData,
    evidenceFor: entry.evidenceFor ?? [],
    evidenceAgainst: entry.evidenceAgainst ?? [],
    alternativeExplanations: entry.alternativeExplanations ?? [],
    cognitiveDistortions: entry.cognitiveDistortions ?? [],
    emotionShift: entry.emotionShift ?? [],
  }));

  if (evaluationEntries.length === 0) {
    return "";
  }

  const cleanedThoughts = sanitizeAutomaticThoughts(readModel.thoughts.map((item) => item.text), emotionNames);
  const situationText = readModel.situation ?? readModel.problemText ?? noData;
  const focusThoughts = cleanedThoughts.length > 0 ? cleanedThoughts.join(", ") : noData;
  const evaluationSection = buildEvaluationSection(evaluationEntries, language, noData);

  if (language === "en") {
    return `# Cognitive Evaluation Report

## Situation
- what happened: ${situationText}
- focus thoughts: ${focusThoughts}

## Reappraisal
${evaluationSection}`;
  }

  return `# Отчет по переосмыслению

## Ситуация
- что произошло: ${situationText}
- мысли в фокусе: ${focusThoughts}

## Переосмысление
${evaluationSection}`;
}

export function buildBeliefWorkSummary(context: SessionContext, language: UiLanguage): string {
  const repairedContext = repairSessionContextForSummary(context);
  const noData = language === "en" ? "no data" : "нет данных";
  const beliefWorkEntries = buildSummaryBeliefWorkEntries(repairedContext, noData);

  if (beliefWorkEntries.length === 0) {
    return "";
  }

  const beliefWorkSection = buildBeliefWorkSection(beliefWorkEntries, language, noData);

  if (language === "en") {
    return `# Belief Work Report

## Belief work
${beliefWorkSection}`;
  }

  return `# Отчет по работе с убеждениями

## Работа с убеждениями
${beliefWorkSection}`;
}
