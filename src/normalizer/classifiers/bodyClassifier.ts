import { normalizeWhitespace } from "../../utils/normalize";

const BODY_REACTION_MARKERS = [
  "сердц", "давлен", "дрож", "напряж", "ком в горле", "сдав",
  "тошнот", "поте", "жар", "холод", "дыш", "дыхани", "груд",
  "голов", "пульс", "в теле", "в груди",
  "heart", "pulse", "pressure", "shak", "tense", "nause",
  "sweat", "breath", "chest", "body felt",
];

const NO_BODY_REACTION_PHRASES = [
  "не замечала", "не заметила", "ничего не замечала", "ничего не заметила",
  "ничего особенного", "не помню",
  "nothing", "nothing specific",
  "i didn't notice anything", "i did not notice anything", "not really",
];

export function looksLikeBodyReaction(text: string): boolean {
  const lower = text.toLowerCase();
  return BODY_REACTION_MARKERS.some((marker) => lower.includes(marker));
}

export function looksLikeNoBodyReaction(text: string): boolean {
  const normalized = normalizeWhitespace(text).toLowerCase();
  return NO_BODY_REACTION_PHRASES.includes(normalized);
}

export function extractBodyReactions(text: string): string[] {
  const normalized = normalizeWhitespace(text);
  return normalized
    .split(/\s+(?:и|and)\s+/iu)
    .map((item) => item.trim().replace(/^[,.;:]+|[,.;:]+$/g, ""))
    .filter(Boolean);
}

export function normalizeBodyReaction(value: string): string {
  return normalizeWhitespace(value)
    .replace(/\bучашается\b/iu, "учащается");
}

export function normalizeBodyReactions(values: string[]): string[] {
  const seen = new Set<string>();
  return values
    .map((value) => normalizeBodyReaction(value))
    .filter((value) => {
      if (!value || seen.has(value)) return false;
      seen.add(value);
      return true;
    });
}
