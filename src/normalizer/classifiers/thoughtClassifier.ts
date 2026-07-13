import { normalizeWhitespace, uniqueStrings } from "../../utils/normalize";
import { classifyAffectivePhrase } from "../../utils/affectNormalizer";

const THOUGHT_MARKERS = [
  // Cognitive framing
  "что ", "если ", "это значит", "это потому что",
  // Negative self-evaluations (I am...)
  "я не ", "мне не ", "меня не ",
  "я плохой", "я плохая", "я ужасн", "я худш",
  "я неудачн", "я слаб", "я никчёмн",
  // Coping difficulty
  "не справ", "не успева", "не умею", "не получится", "не могу",
  "не вижу смысла", "бессмыслен",
  // Should-statements
  "должен", "должна", "должно", "надо", "обязан", "нельзя",
  // Universal negatives
  "всё зря", "все зря", "всё бессмысленно",
  "опять то же самое", "опять как всегда",
  "никогда не", "всегда ",
  // Social/cognitive
  "со мной", "я опять",
  "меня никто не", "никто не поним",
  // English markers
  // Cognitive framing
  "if only", "it means", "what does this mean",
  // Negative self-evaluations
  "i can't", "i am not", "i'm not", "i won't", "i never",
  "i am bad", "i am a failure", "i am worthless", "i am useless",
  "i'm stupid", "i'm an idiot", "i'm the worst", "i'm a burden",
  "i can't do anything right",
  // Coping difficulty
  "not coping", "can't cope", "can't handle", "can't deal with",
  "it's pointless", "no point", "no use", "what's the use",
  "nothing makes sense", "i give up", "i just want to give up",
  "i can't take this anymore",
  // Should-statements
  "should", "must", "have to", "supposed to",
  "i should have", "i shouldn't",
  // Universal negatives
  "always ", "never ", "every time", "nothing ever",
  "same thing over", "same thing again", "keeps happening",
  "why does this keep",
  // Social/cognitive
  "nobody cares", "no one understands", "no one gets it",
  "everyone thinks", "they all think", "no one",
  // Feelings about self
  "what's wrong with me", "why am i like this",
  "i feel trapped", "there's no way out",
  "everything is pointless", "i'll never be able to",
];

export function hasThoughtMarker(text: string): boolean {
  const lower = normalizeWhitespace(text).toLowerCase();
  return THOUGHT_MARKERS.some((marker) => lower.includes(marker));
}

export function looksLikeThought(text: string): boolean {
  return hasThoughtMarker(text);
}

export function splitThoughtCandidates(message: string): string[] {
  return message
    .split(/\r?\n|[;•]/u)
    .map((item) => normalizeWhitespace(item))
    .filter(Boolean)
    .flatMap((item) =>
      item
        .split(/\s+(?:а еще|ещ[её]|also)\s+/iu)
        .map((part) => normalizeWhitespace(part))
        .filter(Boolean),
    );
}

export function extractPrimaryThought(message: string): string {
  const normalized = normalizeWhitespace(message);
  const splitters = [
    /,?\s*(?:и\s+)?(?:появил(?:ась|ись|ось)|появились|почувствовал(?:а)?|почувствовала|возник(?:ла|ли|ло)|испытал(?:а)?|felt|then felt)\b/iu,
    /,?\s*(?:и\s+)?(?:меня\s+)?(?:сразу\s+)?накрыл(?:о|а|и)?\b/iu,
  ];
  const trimMixedEmotionTail = (value: string) =>
    value
      .replace(/,?\s*(?:и\s+)?(?:меня\s+)?(?:сразу\s+)?накрыл(?:о|а|и)?\s+.*$/iu, "")
      .trim()
      .replace(/[,-]\s*$/u, "")
      .trim();

  const words = normalized.split(/\s+/u).length;

  for (const splitter of splitters) {
    const match = normalized.match(splitter);
    if (match && match.index !== undefined && match.index > 0) {
      const candidate = normalized
        .slice(0, match.index)
        .trim()
        .replace(/\bчто я\s+меня\b/iu, "что меня");

      // Only split if the thought part is substantial (3+ words)
      // Otherwise the whole message is likely a single thought
      const candidateWords = candidate.split(/\s+/u).length;
      if (candidateWords >= 3 && words > candidateWords) {
        return trimMixedEmotionTail(candidate);
      }
    }
  }

  return trimMixedEmotionTail(
    normalized.replace(/\bчто я\s+меня\b/iu, "что меня"),
  );
}

export function extractAutomaticThoughts(message: string): string[] {
  const candidates = splitThoughtCandidates(message);
  const normalizedCandidates = candidates.length > 0 ? candidates : [normalizeWhitespace(message)];

  return uniqueStrings(
    normalizedCandidates
      .map((item) => extractPrimaryThought(item))
      .map((item) => item.replace(/^(?:мысли?|thoughts?)\s*[:\-]\s*/iu, "").trim())
      .filter(Boolean),
  );
}

export type ThoughtKind = "emotion" | "state" | "metaphor" | "interpretation" | "thought-like" | "unknown";

export function classifyRawThoughtStatement(text: string): ThoughtKind {
  const affectiveKind = classifyAffectivePhrase(text);
  if (affectiveKind !== "unknown") {
    return affectiveKind;
  }

  if (hasThoughtMarker(text)) {
    return "interpretation";
  }

  return "unknown";
}
