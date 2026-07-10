import { buildDialoguePolicyPrompt } from "../prompts/dialoguePolicyPrompt";
import { buildExtractorPrompt } from "../prompts/extractorPrompt";
import { buildSummarizerPrompt } from "../prompts/summarizerPrompt";
import type {
  DialogueDecision,
  ExtractionResult,
  SessionContext,
  TherapistSummaryInput,
} from "../cbt/sessionContext";
import type { CbtBeliefTypeV3, CbtCaseV3 } from "../cbt/caseModelV3";
import type {
  CaseGoalView,
  CaseProblemView,
  CaseThoughtRecordView,
} from "../cbt/caseModelV3Runtime";
import { stripLegacyDuplicationFields } from "../cbt/caseModelV3Runtime";
import { sanitizeAutomaticThoughts } from "../utils/thoughtSanitizer";
import { DeepSeekProvider } from "./providers/deepSeekProvider";
import { OpenRouterProvider } from "./providers/openRouterProvider";
import type { AiProvider, AppAiProvider } from "./models";

class MockProvider implements AiProvider {
  name = "mock";

  async chat<TInput, TOutput>(params: {
    input: TInput;
    responseFormat?: "json" | "text";
  }): Promise<TOutput> {
    if (params.responseFormat === "json") {
      return {} as TOutput;
    }

    return "" as TOutput;
  }
}

function getProvider(providerName: AppAiProvider): AiProvider {
  if (providerName === "openrouter") {
    return new OpenRouterProvider();
  }

  if (providerName === "deepseek") {
    return new DeepSeekProvider();
  }

  return new MockProvider();
}

function normalizeDeepSeekModelName(value: string) {
  return value.replace(/\[[^\]]+\]$/u, "").trim();
}

function getModelName(value: string | undefined, fallback: string) {
  return value ?? fallback;
}

function getDefaultModel(provider: AppAiProvider) {
  if (provider === "deepseek") {
    const modelName = getModelName(
      import.meta.env.VITE_DEEPSEEK_DEFAULT_MODEL,
      "deepseek-v4-flash",
    );
    return normalizeDeepSeekModelName(modelName);
  }

  return getModelName(import.meta.env.VITE_OPENROUTER_DEFAULT_MODEL, "openrouter/free");
}

function getExtractionModel(provider: AppAiProvider) {
  if (provider === "deepseek") {
    const modelName = getModelName(
      import.meta.env.VITE_DEEPSEEK_EXTRACTION_MODEL ?? import.meta.env.VITE_DEEPSEEK_DEFAULT_MODEL,
      "deepseek-v4-flash",
    );
    return normalizeDeepSeekModelName(modelName);
  }

  return getModelName(
    import.meta.env.VITE_OPENROUTER_EXTRACTION_MODEL ?? import.meta.env.VITE_OPENROUTER_DEFAULT_MODEL,
    "openrouter/free",
  );
}

function getSummaryModel(provider: AppAiProvider) {
  if (provider === "deepseek") {
    const modelName = getModelName(
      import.meta.env.VITE_DEEPSEEK_SUMMARY_MODEL ?? import.meta.env.VITE_DEEPSEEK_DEFAULT_MODEL,
      "deepseek-v4-pro",
    );
    return normalizeDeepSeekModelName(modelName);
  }

  return getModelName(import.meta.env.VITE_OPENROUTER_SUMMARY_MODEL, "openrouter/free");
}

function normalizeSuggestedScaleQuestion(value: string) {
  return value
    .replace(/from 0 to 10/giu, "from 0 to 100")
    .replace(/scale of 0 to 10/giu, "scale of 0 to 100")
    .replace(/0 to 10/giu, "0 to 100")
    .replace(/от 0 до 10/giu, "от 0 до 100")
    .replace(/0 до 10/giu, "0 до 100");
}

function getLanguageInstruction(language: TherapistSummaryInput["uiLanguage"]) {
  return language === "en"
    ? "All client-facing text must be in English."
    : "All client-facing text must be in Russian.";
}

type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as JsonRecord)
    : undefined;
}

function normalizeWhitespace(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

function maybeRepairMojibake(value: string) {
  if (!/[ÐÑÃÂâ]/.test(value)) {
    return normalizeWhitespace(value);
  }

  try {
    const bytes = Uint8Array.from(Array.from(value).map((char) => char.charCodeAt(0) & 0xff));
    const repaired = new TextDecoder("utf-8").decode(bytes);
    return /[A-Za-zА-Яа-яЁё]/.test(repaired)
      ? normalizeWhitespace(repaired)
      : normalizeWhitespace(value);
  } catch {
    return normalizeWhitespace(value);
  }
}

function splitEmotionNameAndIntensity(value: string) {
  const normalized = maybeRepairMojibake(value);
  const match = normalized.match(/^(.*?)[\s(,-]+(100|[1-9]?\d)\)?\s*$/u);
  if (!match) {
    return {
      name: normalized,
      intensity0to100: undefined as number | undefined,
    };
  }

  const name = normalizeWhitespace(match[1]);
  const intensity = Number(match[2]);
  return {
    name,
    intensity0to100:
      Number.isFinite(intensity) && intensity >= 0 && intensity <= 100
        ? intensity
        : undefined,
  };
}
function normalizeText(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }

  const normalized = maybeRepairMojibake(value);
  return normalized.length > 0 ? normalized : undefined;
}

function normalizeBoolean(value: unknown, fallback: boolean) {
  if (typeof value === "boolean") {
    return value;
  }

  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (["true", "yes", "1", "да"].includes(normalized)) {
      return true;
    }
    if (["false", "no", "0", "нет"].includes(normalized)) {
      return false;
    }
  }

  return fallback;
}

function stringFromLabeledObject(value: unknown): string | undefined {
  const record = asRecord(value);
  if (!record) {
    return undefined;
  }

  return (
    normalizeText(record.name) ??
    normalizeText(record.label) ??
    normalizeText(record.text) ??
    normalizeText(record.rawText) ??
    normalizeText(record.value)
  );
}

function normalizeStringArray(value: unknown): string[] {
  if (typeof value === "string") {
    return normalizeText(value) ? [normalizeText(value)!] : [];
  }

  if (Array.isArray(value)) {
    return value
      .map((item) => normalizeText(item) ?? stringFromLabeledObject(item))
      .filter((item): item is string => Boolean(item));
  }

  const record = asRecord(value);
  if (!record) {
    return [];
  }

  return Object.entries(record)
    .flatMap(([key, itemValue]) => {
      if (typeof itemValue === "boolean") {
        return itemValue ? [key] : [];
      }

      const normalizedValue = normalizeText(itemValue)?.toLowerCase();
      if (!normalizedValue) {
        return [];
      }

      if (["yes", "true", "unclear", "present", "mentioned", "risk"].includes(normalizedValue)) {
        return [key];
      }

      if (["no", "false", "unknown", "none", "not mentioned"].includes(normalizedValue)) {
        return [];
      }

      return [`${key}: ${normalizeText(itemValue)}`];
    })
    .filter(Boolean);
}

function normalizeEmotionArray(value: unknown) {
  if (!Array.isArray(value)) {
    return undefined;
  }

  const emotions = value
    .map((item) => {
      if (typeof item === "string") {
        return splitEmotionNameAndIntensity(item);
      }

      const record = asRecord(item);
      if (!record) {
        return undefined;
      }

      const rawName =
        normalizeText(record.name) ??
        normalizeText(record.label) ??
        normalizeText(record.emotion);

      if (!rawName) {
        return undefined;
      }

      const parsedName = splitEmotionNameAndIntensity(rawName);
      const intensityRaw = record.intensity0to100 ?? record.intensity ?? record.value;
      const intensity =
        typeof intensityRaw === "number"
          ? intensityRaw
          : typeof intensityRaw === "string"
            ? Number(intensityRaw)
            : undefined;

      return {
        name: parsedName.name,
        intensity0to100:
          Number.isFinite(intensity)
            ? intensity
            : parsedName.intensity0to100,
      };
    })
    .filter((item): item is { name: string; intensity0to100: number | undefined } => Boolean(item));

  return emotions.length > 0 ? emotions : undefined;
}

function normalizePatchValue(value: unknown): unknown {
  if (typeof value === "string") {
    return maybeRepairMojibake(value);
  }

  if (Array.isArray(value)) {
    return value.map((item) => normalizePatchValue(item));
  }

  const record = asRecord(value);
  if (!record) {
    return value;
  }

  return Object.fromEntries(
    Object.entries(record).map(([key, itemValue]) => [key, normalizePatchValue(itemValue)]),
  );
}

function normalizeCaseDataV3Patch(value: unknown): Partial<CbtCaseV3> | undefined {
  const patch = asRecord(value);
  if (!patch) {
    return undefined;
  }

  const normalized: Partial<CbtCaseV3> = {};

  if (Array.isArray(patch.problems)) {
    const problems = patch.problems
      .map((item, index) => {
        const record = asRecord(item);
        if (!record) {
          return undefined;
        }

        const text = normalizeText(record.text);
        if (!text) {
          return undefined;
        }

        return {
          id: normalizeText(record.id) ?? `PR${index + 1}`,
          text,
          onset: normalizeText(record.onset),
          frequency: normalizeText(record.frequency),
          triggers: normalizeStringArray(record.triggers),
          whatHelps: normalizeText(record.whatHelps),
          whatWorsens: normalizeText(record.whatWorsens),
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item));

    if (problems.length > 0) {
      normalized.problems = problems;
    }
  }

  if (Array.isArray(patch.goals)) {
    const goals = patch.goals
      .map((item, index) => {
        const record = asRecord(item);
        const text = record
          ? normalizeText(record.text) ?? normalizeText(record.rawText)
          : normalizeText(item);

        if (!text) {
          return undefined;
        }

        return {
          id: record ? normalizeText(record.id) ?? `GO${index + 1}` : `GO${index + 1}`,
          text,
          behavioralVersion: record ? normalizeText(record.behavioralVersion) : undefined,
          timeframe: record ? normalizeText(record.timeframe) : undefined,
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item));

    if (goals.length > 0) {
      normalized.goals = goals;
    }
  }

  if (Array.isArray(patch.thoughtRecords)) {
    const thoughtRecords = patch.thoughtRecords
      .map((item, index) => {
        const record = asRecord(item);
        if (!record) {
          return undefined;
        }

        const emotions = normalizeEmotionArray(record.emotions) ?? [];
        const thoughts = sanitizeAutomaticThoughts(
          normalizeStringArray(record.thoughts).map((thought, thoughtIndex) => {
            const thoughtRecord = Array.isArray(record.thoughts)
              ? asRecord(record.thoughts[thoughtIndex])
              : undefined;
            return thoughtRecord ? normalizeText(thoughtRecord.text) ?? thought : thought;
          }),
          emotions.map((emotion) => emotion.name),
        );

        const hasData = [
          normalizeText(record.situation),
          normalizeText(record.timePlacePeople),
          normalizeText(record.meaning),
          normalizeText(record.behavior),
          normalizeText(record.avoidance),
          normalizeText(record.shortTermConsequences),
          normalizeText(record.longTermConsequences),
        ].some(Boolean) || thoughts.length > 0 || emotions.length > 0;

        if (!hasData) {
          return undefined;
        }

        return {
          id: normalizeText(record.id) ?? `TR${index + 1}`,
          sessionId: normalizeText(record.sessionId) ?? "S1",
          problemId: normalizeText(record.problemId),
          situation: normalizeText(record.situation),
          timePlacePeople: normalizeText(record.timePlacePeople),
          thoughts: thoughts.map((text, thoughtIndex) => ({
            id:
              (Array.isArray(record.thoughts) && asRecord(record.thoughts[thoughtIndex])
                ? normalizeText(asRecord(record.thoughts[thoughtIndex])?.id)
                : undefined) ?? `AT${thoughtIndex + 1}`,
            text,
          })),
          meaning: normalizeText(record.meaning),
          emotions: emotions.map((emotion, emotionIndex) => ({
            id:
              (Array.isArray(record.emotions) && asRecord(record.emotions[emotionIndex])
                ? normalizeText(asRecord(record.emotions[emotionIndex])?.id)
                : undefined) ?? `EM${emotionIndex + 1}`,
            emotion: emotion.name,
            value0to100: emotion.intensity0to100,
          })),
          bodyReactions: normalizeStringArray(record.bodyReactions),
          behavior: normalizeText(record.behavior),
          avoidance: normalizeText(record.avoidance),
          safetyBehaviors: normalizeStringArray(record.safetyBehaviors),
          shortTermConsequences: normalizeText(record.shortTermConsequences),
          longTermConsequences: normalizeText(record.longTermConsequences),
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item));

    if (thoughtRecords.length > 0) {
      normalized.thoughtRecords = thoughtRecords;
    }
  }

  if (Array.isArray(patch.downwardArrows)) {
    const downwardArrows = patch.downwardArrows
      .map((item, index) => {
        const record = asRecord(item);
        if (!record) {
          return undefined;
        }

        const steps = Array.isArray(record.steps)
          ? record.steps
              .map((step) => {
                const stepRecord = asRecord(step);
                if (!stepRecord) {
                  return undefined;
                }

                const question = normalizeText(stepRecord.question);
                const answer = normalizeText(stepRecord.answer);
                if (!question && !answer) {
                  return undefined;
                }

                return {
                  question: question ?? "What does this mean?",
                  answer: answer ?? "",
                };
              })
              .filter((step): step is NonNullable<typeof step> => Boolean(step))
          : [];

        const sourceThoughtId = normalizeText(record.sourceThoughtId) ?? normalizeText(record.thoughtId);
        if (!sourceThoughtId || steps.length === 0) {
          return undefined;
        }

        return {
          id: normalizeText(record.id) ?? `DA${index + 1}`,
          sessionId: normalizeText(record.sessionId) ?? "S1",
          sourceThoughtId,
          steps,
          resultBeliefId: normalizeText(record.resultBeliefId),
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item));

    if (downwardArrows.length > 0) {
      normalized.downwardArrows = downwardArrows;
    }
  }

  if (Array.isArray(patch.beliefs)) {
    const beliefs = patch.beliefs
      .map((item, index) => {
        const record = asRecord(item);
        if (!record) {
          return undefined;
        }

        const text = normalizeText(record.text);
        const sourceThoughtId = normalizeText(record.sourceThoughtId) ?? normalizeText(record.thoughtId);
        if (!text || !sourceThoughtId) {
          return undefined;
        }

        const confidenceRaw = record.confidence0to100 ?? record.confidence ?? record.belief0to100;
        const confidence =
          typeof confidenceRaw === "number"
            ? confidenceRaw
            : typeof confidenceRaw === "string" && Number.isFinite(Number(confidenceRaw))
              ? Number(confidenceRaw)
              : undefined;
        const typeRaw = normalizeText(record.type);
        const beliefType: CbtBeliefTypeV3 = typeRaw === "core" ? "core" : "intermediate";

        return {
          id: normalizeText(record.id) ?? `BL${index + 1}`,
          sessionId: normalizeText(record.sessionId) ?? "S1",
          sourceThoughtId,
          type: beliefType,
          text,
          confidence0to100: confidence,
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item));

    if (beliefs.length > 0) {
      normalized.beliefs = beliefs;
    }
  }

  if (Array.isArray(patch.beliefReviews)) {
    const beliefReviews = patch.beliefReviews
      .map((item, index) => {
        const record = asRecord(item);
        if (!record) {
          return undefined;
        }

        const beliefId = normalizeText(record.beliefId);
        if (!beliefId) {
          return undefined;
        }

        const confidenceBeforeRaw = record.confidenceBefore ?? record.beliefBefore ?? record.confidence0to100Before;
        const confidenceAfterRaw = record.confidenceAfter ?? record.beliefAfter ?? record.confidence0to100After;
        const confidenceBefore =
          typeof confidenceBeforeRaw === "number"
            ? confidenceBeforeRaw
            : typeof confidenceBeforeRaw === "string" && Number.isFinite(Number(confidenceBeforeRaw))
              ? Number(confidenceBeforeRaw)
              : undefined;
        const confidenceAfter =
          typeof confidenceAfterRaw === "number"
            ? confidenceAfterRaw
            : typeof confidenceAfterRaw === "string" && Number.isFinite(Number(confidenceAfterRaw))
              ? Number(confidenceAfterRaw)
              : undefined;

        const hasContent =
          typeof confidenceBefore === "number" ||
          typeof confidenceAfter === "number" ||
          normalizeStringArray(record.evidenceFor).length > 0 ||
          normalizeStringArray(record.evidenceAgainst).length > 0 ||
          normalizeStringArray(record.alternativeExplanations).length > 0 ||
          normalizeStringArray(record.advantages).length > 0 ||
          normalizeStringArray(record.disadvantages).length > 0 ||
          Boolean(normalizeText(record.rationalResponse)) ||
          Boolean(normalizeText(record.newBeliefId));

        if (!hasContent) {
          return undefined;
        }

        return {
          id: normalizeText(record.id) ?? `BR${index + 1}`,
          sessionId: normalizeText(record.sessionId) ?? "S1",
          beliefId,
          confidenceBefore,
          confidenceAfter,
          evidenceFor: normalizeStringArray(record.evidenceFor),
          evidenceAgainst: normalizeStringArray(record.evidenceAgainst),
          alternativeExplanations: normalizeStringArray(record.alternativeExplanations),
          advantages: normalizeStringArray(record.advantages),
          disadvantages: normalizeStringArray(record.disadvantages),
          rationalResponse: normalizeText(record.rationalResponse),
          newBeliefId: normalizeText(record.newBeliefId),
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item));

    if (beliefReviews.length > 0) {
      normalized.beliefReviews = beliefReviews;
    }
  }

  if (Array.isArray(patch.adaptiveBeliefs)) {
    const adaptiveBeliefs = patch.adaptiveBeliefs
      .map((item, index) => {
        const record = asRecord(item);
        if (!record) {
          return undefined;
        }

        const text = normalizeText(record.text);
        const sourceBeliefId = normalizeText(record.sourceBeliefId) ?? normalizeText(record.beliefId);
        if (!text || !sourceBeliefId) {
          return undefined;
        }

        const confidenceRaw = record.confidence0to100 ?? record.confidence ?? record.belief0to100;
        const confidence =
          typeof confidenceRaw === "number"
            ? confidenceRaw
            : typeof confidenceRaw === "string" && Number.isFinite(Number(confidenceRaw))
              ? Number(confidenceRaw)
              : undefined;

        return {
          id: normalizeText(record.id) ?? `AB${index + 1}`,
          sessionId: normalizeText(record.sessionId) ?? "S1",
          sourceBeliefId,
          text,
          confidence0to100: confidence,
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item));

    if (adaptiveBeliefs.length > 0) {
      normalized.adaptiveBeliefs = adaptiveBeliefs;
    }
  }

  if (Array.isArray(patch.behavioralExperiments)) {
    const behavioralExperiments = patch.behavioralExperiments
      .map((item, index) => {
        const record = asRecord(item);
        if (!record) {
          return undefined;
        }

        const goal = normalizeText(record.goal);
        const prediction = normalizeText(record.prediction);
        const action = normalizeText(record.action);
        const result = normalizeText(record.result);
        const learning = normalizeText(record.learning);
        const kindRaw = normalizeText(record.kind);

        if (!goal && !prediction && !action && !result && !learning) {
          return undefined;
        }

        const kind: "behavioralExperiment" | "observation" | "repetition" | "confirmationDiary" | undefined =
          kindRaw === "behavioralexperiment" || kindRaw === "behavioralExperiment"
            ? "behavioralExperiment"
            : kindRaw === "repetition"
              ? "repetition"
              : kindRaw === "confirmationdiary" || kindRaw === "confirmationDiary"
                ? "confirmationDiary"
                : kindRaw === "observation"
                  ? "observation"
                  : undefined;

        return {
          id: normalizeText(record.id) ?? `BE${index + 1}`,
          sessionId: normalizeText(record.sessionId) ?? "S1",
          thoughtId: normalizeText(record.thoughtId),
          beliefId: normalizeText(record.beliefId),
          adaptiveBeliefId: normalizeText(record.adaptiveBeliefId),
          kind,
          goal,
          prediction,
          action,
          result,
          learning,
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item));

    if (behavioralExperiments.length > 0) {
      normalized.behavioralExperiments = behavioralExperiments;
    }
  }

  return Object.keys(normalized).length > 0 ? normalized : undefined;
}

function syncLegacyFieldsFromCaseDataPatch(normalized: NormalizedSessionContextPatch) {
  const firstProblem = normalized.caseDataV3?.problems?.[0];
  const firstThoughtRecord = normalized.caseDataV3?.thoughtRecords?.[0];
  const goals = normalized.caseDataV3?.goals;

  if (firstProblem) {
    normalized.mainComplaint = {
      text: firstProblem.text,
      onset: firstProblem.onset,
      frequency: firstProblem.frequency,
      triggers: firstProblem.triggers,
      whatHelps: firstProblem.whatHelps,
      whatWorsens: firstProblem.whatWorsens,
    };
  }

  if (firstThoughtRecord) {
    normalized.recentEpisode = {
      situation: firstThoughtRecord.situation,
      timePlacePeople: firstThoughtRecord.timePlacePeople,
      thoughts: firstThoughtRecord.thoughts.map((thought) => thought.text),
      meaning: firstThoughtRecord.meaning,
      emotions: firstThoughtRecord.emotions.map((emotion) => ({
        name: emotion.emotion,
        intensity0to100: emotion.value0to100,
      })),
      bodyReactions: firstThoughtRecord.bodyReactions,
      behavior: firstThoughtRecord.behavior,
      avoidance: firstThoughtRecord.avoidance,
      safetyBehaviors: firstThoughtRecord.safetyBehaviors,
      shortTermConsequences: firstThoughtRecord.shortTermConsequences,
      longTermConsequences: firstThoughtRecord.longTermConsequences,
    };
  }

  if (goals && goals.length > 0) {
    normalized.goals = goals.map((goal) => ({
      rawText: goal.text,
      behavioralVersion: goal.behavioralVersion,
      timeframe: goal.timeframe,
    }));
  }
}

function syncCaseDataPatchFromLegacyFields(normalized: NormalizedSessionContextPatch) {
  const caseDataV3: Partial<CbtCaseV3> = {
    ...(normalized.caseDataV3 ?? {}),
  };

  if (normalized.mainComplaint?.text) {
    caseDataV3.problems = [{
      id: caseDataV3.problems?.[0]?.id ?? "PR1",
      text: normalized.mainComplaint.text,
      onset: normalized.mainComplaint.onset,
      frequency: normalized.mainComplaint.frequency,
      triggers: normalized.mainComplaint.triggers ?? [],
      whatHelps: normalized.mainComplaint.whatHelps,
      whatWorsens: normalized.mainComplaint.whatWorsens,
    }];
  }

  if (normalized.recentEpisode) {
    const thoughts = sanitizeAutomaticThoughts(
      normalized.recentEpisode.thoughts ?? [],
      (normalized.recentEpisode.emotions ?? []).map((item) => item.name),
    );
    const hasThoughtRecordData = [
      normalized.recentEpisode.situation,
      normalized.recentEpisode.timePlacePeople,
      normalized.recentEpisode.meaning,
      normalized.recentEpisode.behavior,
      normalized.recentEpisode.avoidance,
      normalized.recentEpisode.shortTermConsequences,
      normalized.recentEpisode.longTermConsequences,
    ].some(Boolean) || thoughts.length > 0 || (normalized.recentEpisode.emotions?.length ?? 0) > 0;

    if (hasThoughtRecordData) {
      caseDataV3.thoughtRecords = [{
        id: caseDataV3.thoughtRecords?.[0]?.id ?? "TR1",
        sessionId: caseDataV3.thoughtRecords?.[0]?.sessionId ?? "S1",
        problemId: caseDataV3.problems?.[0]?.id,
        situation: normalized.recentEpisode.situation,
        timePlacePeople: normalized.recentEpisode.timePlacePeople,
        thoughts: thoughts.map((text, index) => ({
          id: caseDataV3.thoughtRecords?.[0]?.thoughts[index]?.id ?? `AT${index + 1}`,
          text,
        })),
        meaning: normalized.recentEpisode.meaning,
        emotions: (normalized.recentEpisode.emotions ?? []).map((emotion, index) => ({
          id: caseDataV3.thoughtRecords?.[0]?.emotions[index]?.id ?? `EM${index + 1}`,
          emotion: emotion.name,
          value0to100: emotion.intensity0to100,
        })),
        bodyReactions: normalized.recentEpisode.bodyReactions ?? [],
        behavior: normalized.recentEpisode.behavior,
        avoidance: normalized.recentEpisode.avoidance,
        safetyBehaviors: normalized.recentEpisode.safetyBehaviors ?? [],
        shortTermConsequences: normalized.recentEpisode.shortTermConsequences,
        longTermConsequences: normalized.recentEpisode.longTermConsequences,
      }];
    }
  }

  if (normalized.goals && normalized.goals.length > 0) {
    caseDataV3.goals = normalized.goals.map((goal, index) => ({
      id: caseDataV3.goals?.[index]?.id ?? `GO${index + 1}`,
      text: goal.rawText,
      behavioralVersion: goal.behavioralVersion,
      timeframe: goal.timeframe,
    }));
  }

  if (Object.keys(caseDataV3).length > 0) {
    normalized.caseDataV3 = caseDataV3 as SessionContext["caseDataV3"];
  }
}

type NormalizedSessionContextPatch = Partial<SessionContext> & {
  mainComplaint?: CaseProblemView;
  recentEpisode?: CaseThoughtRecordView;
  goals?: CaseGoalView[];
};

function normalizeSessionContextPatch(value: unknown): Partial<SessionContext> {
  const patch = asRecord(normalizePatchValue(value)) ?? {};
  const normalized: NormalizedSessionContextPatch = {};

  const clientName = normalizeText(patch.clientName);
  if (clientName) {
    normalized.clientName = clientName;
  }

  const caseDataV3 = normalizeCaseDataV3Patch(patch.caseDataV3);
  if (caseDataV3) {
    normalized.caseDataV3 = caseDataV3 as SessionContext["caseDataV3"];
  }

  const currentState = asRecord(patch.currentState);
  if (currentState) {
    normalized.currentState = {
      ...(normalizeText(currentState.weekSummary) ? { weekSummary: normalizeText(currentState.weekSummary) } : {}),
      ...(normalizeText(currentState.positiveChanges) ? { positiveChanges: normalizeText(currentState.positiveChanges) } : {}),
      ...(normalizeText(currentState.worseningFactors) ? { worseningFactors: normalizeText(currentState.worseningFactors) } : {}),
      mainEmotions: normalizeStringArray(currentState.mainEmotions),
      ...(typeof currentState.score0to100 === "number"
        ? { score0to100: currentState.score0to100 }
        : typeof currentState.score0to100 === "string" && Number.isFinite(Number(currentState.score0to100))
          ? { score0to100: Number(currentState.score0to100) }
          : {}),
    };
  }

  const mainComplaint = asRecord(patch.mainComplaint);
  if (mainComplaint) {
    normalized.mainComplaint = {
      ...(normalizeText(mainComplaint.text) ? { text: normalizeText(mainComplaint.text) } : {}),
      ...(normalizeText(mainComplaint.onset) ? { onset: normalizeText(mainComplaint.onset) } : {}),
      ...(normalizeText(mainComplaint.frequency) ? { frequency: normalizeText(mainComplaint.frequency) } : {}),
      ...(normalizeText(mainComplaint.whatHelps) ? { whatHelps: normalizeText(mainComplaint.whatHelps) } : {}),
      ...(normalizeText(mainComplaint.whatWorsens) ? { whatWorsens: normalizeText(mainComplaint.whatWorsens) } : {}),
      triggers: normalizeStringArray(mainComplaint.triggers),
    };
  }

  const recentEpisode = asRecord(patch.recentEpisode);
  if (recentEpisode) {
    const normalizedEmotions = normalizeEmotionArray(recentEpisode.emotions) ?? [];
    normalized.recentEpisode = {
      ...(normalizeText(recentEpisode.situation) ? { situation: normalizeText(recentEpisode.situation) } : {}),
      ...(normalizeText(recentEpisode.timePlacePeople) ? { timePlacePeople: normalizeText(recentEpisode.timePlacePeople) } : {}),
      ...(normalizeText(recentEpisode.meaning) ? { meaning: normalizeText(recentEpisode.meaning) } : {}),
      ...(normalizeText(recentEpisode.behavior) ? { behavior: normalizeText(recentEpisode.behavior) } : {}),
      ...(normalizeText(recentEpisode.avoidance) ? { avoidance: normalizeText(recentEpisode.avoidance) } : {}),
      ...(normalizeText(recentEpisode.shortTermConsequences)
        ? { shortTermConsequences: normalizeText(recentEpisode.shortTermConsequences) }
        : {}),
      ...(normalizeText(recentEpisode.longTermConsequences)
        ? { longTermConsequences: normalizeText(recentEpisode.longTermConsequences) }
        : {}),
      thoughts: sanitizeAutomaticThoughts(
        normalizeStringArray(recentEpisode.thoughts),
        normalizedEmotions.map((item) => item.name),
      ),
      bodyReactions: normalizeStringArray(recentEpisode.bodyReactions),
      safetyBehaviors: normalizeStringArray(recentEpisode.safetyBehaviors),
      emotions: normalizedEmotions,
    };
  }

  const risks = asRecord(patch.risks);
  if (risks) {
    normalized.risks = {
      suicidalThoughts: (normalizeText(risks.suicidalThoughts) as SessionContext["risks"]["suicidalThoughts"]) ?? "unknown",
      selfHarm: (normalizeText(risks.selfHarm) as SessionContext["risks"]["selfHarm"]) ?? "unknown",
      dangerToOthers: (normalizeText(risks.dangerToOthers) as SessionContext["risks"]["dangerToOthers"]) ?? "unknown",
      alcoholOrDrugs: (normalizeText(risks.alcoholOrDrugs) as SessionContext["risks"]["alcoholOrDrugs"]) ?? "unknown",
      medication: (normalizeText(risks.medication) as SessionContext["risks"]["medication"]) ?? "unknown",
      ...(normalizeText(risks.crisisNotes) ? { crisisNotes: normalizeText(risks.crisisNotes) } : {}),
    };
  }

  const goals = Array.isArray(patch.goals)
    ? patch.goals
        .map((item) => {
          const record = asRecord(item);
          const rawText = record
            ? normalizeText(record.rawText) ?? normalizeText(record.text)
            : normalizeText(item);

          return rawText ? { rawText } : undefined;
        })
        .filter((item): item is { rawText: string } => Boolean(item))
    : [];
  if (goals.length > 0) {
    normalized.goals = goals;
  }

  const expectations = asRecord(patch.expectations);
  if (expectations) {
    normalized.expectations = {
      ...(normalizeText(expectations.fromTherapist)
        ? { fromTherapist: normalizeText(expectations.fromTherapist) }
        : {}),
      ...(normalizeText(expectations.fromTherapy)
        ? { fromTherapy: normalizeText(expectations.fromTherapy) }
        : {}),
      ...(normalizeText(expectations.doubts) ? { doubts: normalizeText(expectations.doubts) } : {}),
      ...(normalizeText(expectations.previousTherapyExperience)
        ? { previousTherapyExperience: normalizeText(expectations.previousTherapyExperience) }
        : {}),
    };
  }

  const agendaItems = normalizeStringArray(patch.agendaItems);
  if (agendaItems.length > 0) {
    normalized.agendaItems = agendaItems;
  }

  const unclearPoints = normalizeStringArray(patch.unclearPoints);
  if (unclearPoints.length > 0) {
    normalized.unclearPoints = unclearPoints;
  }

  syncLegacyFieldsFromCaseDataPatch(normalized);
  syncCaseDataPatchFromLegacyFields(normalized);

  return stripLegacyDuplicationFields(normalized) as Partial<SessionContext>;
}

function normalizeExtractionResult(raw: unknown): ExtractionResult {
  const payload = asRecord(raw) ?? {};
  const patchSource = asRecord(payload.patch) ?? {};
  const nestedPatch = asRecord(patchSource.sessionContext);
  const notes = normalizeStringArray(payload.notes);
  const confidenceValue = payload.confidence;
  const confidence =
    typeof confidenceValue === "number"
      ? confidenceValue
      : typeof confidenceValue === "string"
        ? Number(confidenceValue)
        : 0;

  return {
    patch: normalizeSessionContextPatch(nestedPatch ?? patchSource),
    detectedRisks: normalizeStringArray(payload.detectedRisks),
    confidence: Number.isFinite(confidence) ? confidence : 0,
    notes,
  };
}

function normalizeDecisionResult(raw: unknown): DialogueDecision {
  const payload = asRecord(raw) ?? {};
  const nextStage =
    normalizeText(payload.nextStage) ??
    normalizeText(payload.stage) ??
    normalizeText(payload.next_step) ??
    "";
  const suggestedQuestion =
    normalizeText(payload.suggestedQuestion) ??
    normalizeText(payload.nextQuestion) ??
    normalizeText(payload.question) ??
    normalizeText(payload.ask) ??
    "";
  const microSummary = normalizeText(payload.microSummary) ?? normalizeText(payload.summary);

  return {
    nextStage: nextStage as DialogueDecision["nextStage"],
    missingFields: normalizeStringArray(payload.missingFields),
    shouldAskClarifyingQuestion: normalizeBoolean(payload.shouldAskClarifyingQuestion, true),
    suggestedQuestion: normalizeSuggestedScaleQuestion(suggestedQuestion),
    shouldMakeMicroSummary: normalizeBoolean(
      payload.shouldMakeMicroSummary,
      Boolean(microSummary),
    ),
    microSummary,
  };
}

function normalizeSummaryResult(raw: unknown) {
  return normalizeText(raw) ?? "";
}

export async function extractWithAi(input: TherapistSummaryInput) {
  const provider = getProvider(input.provider);
  const raw = await provider.chat<TherapistSummaryInput, unknown>({
    model: getExtractionModel(input.provider),
    systemPrompt: buildExtractorPrompt(),
    userPrompt:
      `Extract facts and return JSON only. ${getLanguageInstruction(input.uiLanguage)} ` +
      "In patch, do not wrap fields inside sessionContext. Prefer caseDataV3.problems, caseDataV3.thoughtRecords, caseDataV3.goals, caseDataV3.downwardArrows, caseDataV3.beliefs, caseDataV3.beliefReviews, caseDataV3.adaptiveBeliefs, and caseDataV3.behavioralExperiments as the primary structure. Return notes and detectedRisks as arrays. Use arrays of strings instead of objects like {label, value} for textual lists.",
    responseFormat: "json",
    input,
  });

  return normalizeExtractionResult(raw);
}

export async function decideWithAi(input: TherapistSummaryInput) {
  const provider = getProvider(input.provider);
  const raw = await provider.chat<TherapistSummaryInput, unknown>({
    model: getDefaultModel(input.provider),
    systemPrompt: buildDialoguePolicyPrompt(),
    userPrompt:
      `Return JSON only with keys nextStage, missingFields, shouldAskClarifyingQuestion, suggestedQuestion, shouldMakeMicroSummary, microSummary. ${getLanguageInstruction(input.uiLanguage)}`,
    responseFormat: "json",
    input,
  });

  return normalizeDecisionResult(raw);
}

export async function summarizeWithAi(input: TherapistSummaryInput) {
  const provider = getProvider(input.provider);
  const raw = await provider.chat<TherapistSummaryInput, unknown>({
    model: getSummaryModel(input.provider),
    systemPrompt: buildSummarizerPrompt(),
    userPrompt: `Prepare the therapist summary. ${getLanguageInstruction(input.uiLanguage)}`,
    responseFormat: "text",
    input,
  });

  return normalizeSummaryResult(raw);
}


