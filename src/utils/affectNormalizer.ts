export type CanonicalAffect =
  | "тревога"
  | "страх"
  | "стыд"
  | "вина"
  | "злость"
  | "грусть"
  | "печаль"
  | "раздражение"
  | "беспомощность"
  | "напряжение"
  | "обида"
  | "досада"
  | "жалость"
  | "anxiety"
  | "fear"
  | "shame"
  | "guilt"
  | "anger"
  | "sadness"
  | "helplessness"
  | "tension"
  | "resentment"
  | "frustration"
  | "disappointment";

export type AffectivePhraseKind = "emotion" | "state" | "metaphor" | "interpretation" | "unknown";

export interface AffectiveMatch {
  canonical: CanonicalAffect;
  kind: "emotion" | "state";
}

function wholeWordPattern(stem: string, flags = "iu") {
  return new RegExp(`(^|[^\\p{L}])${stem}(?=$|[^\\p{L}])`, flags);
}

const exactEmotionLexicon: CanonicalAffect[] = [
  "тревога",
  "страх",
  "стыд",
  "вина",
  "злость",
  "грусть",
  "печаль",
  "раздражение",
  "беспомощность",
  "напряжение",
  "обида",
  "досада",
  "жалость",
  "anxiety",
  "fear",
  "shame",
  "guilt",
  "anger",
  "sadness",
  "helplessness",
  "tension",
  "resentment",
  "frustration",
  "disappointment",
];

const affectPatternMap: Array<{ canonical: CanonicalAffect; kind: "emotion" | "state"; patterns: RegExp[] }> = [
  { canonical: "тревога", kind: "emotion", patterns: [wholeWordPattern("тревог[а-я]*"), wholeWordPattern("волнени[ея]")] },
  { canonical: "страх", kind: "emotion", patterns: [wholeWordPattern("страх[а-я]*"), wholeWordPattern("боюсь")] },
  { canonical: "стыд", kind: "emotion", patterns: [wholeWordPattern("стыд[а-я]*")] },
  { canonical: "вина", kind: "emotion", patterns: [wholeWordPattern("вин[а-я]*")] },
  { canonical: "злость", kind: "emotion", patterns: [wholeWordPattern("злост[ьа-я]*"), wholeWordPattern("злюсь")] },
  { canonical: "грусть", kind: "emotion", patterns: [wholeWordPattern("груст[ьа-я]*")] },
  { canonical: "печаль", kind: "emotion", patterns: [wholeWordPattern("печал[ьа-я]*")] },
  { canonical: "раздражение", kind: "emotion", patterns: [wholeWordPattern("раздраж[а-я]*")] },
  { canonical: "беспомощность", kind: "emotion", patterns: [wholeWordPattern("беспомощн[а-я]*")] },
  {
    canonical: "напряжение",
    kind: "state",
    patterns: [
      wholeWordPattern("напряж[а-я]*"),
      /отсутствие расслабления/iu,
      /не могу расслабиться/iu,
      /не получается расслабиться/iu,
      /в состоянии спешки/iu,
      /спешк[а-я]*/iu,
      /все успеть/iu,
      /\brushing all day\b/i,
      /\brushing\b/i,
      /\brushing to keep up\b/i,
    ],
  },
  { canonical: "обида", kind: "emotion", patterns: [wholeWordPattern("обид[а-я]*")] },
  { canonical: "досада", kind: "emotion", patterns: [wholeWordPattern("досад[а-я]*")] },
  { canonical: "жалость", kind: "emotion", patterns: [wholeWordPattern("жалост[а-я]*")] },
  { canonical: "anxiety", kind: "emotion", patterns: [/\banxiet(y|ies)\b/i, /\bworried\b/i] },
  { canonical: "fear", kind: "emotion", patterns: [/\bfear[a-z]*\b/i, /\bafraid\b/i] },
  { canonical: "shame", kind: "emotion", patterns: [/\bshame[a-z]*\b/i] },
  { canonical: "guilt", kind: "emotion", patterns: [/\bguilt[a-z]*\b/i, /\bguilty\b/i] },
  { canonical: "anger", kind: "emotion", patterns: [/\banger\b/i, /\bangry\b/i] },
  { canonical: "sadness", kind: "emotion", patterns: [/\bsad(ness)?\b/i] },
  { canonical: "helplessness", kind: "emotion", patterns: [/\bhelpless[a-z]*\b/i] },
  {
    canonical: "tension",
    kind: "state",
    patterns: [
      /\btens(e|ion|ed)\b/i,
      /\bcan't relax\b/i,
      /\bcannot relax\b/i,
      /\brushing all day\b/i,
      /\bin a rush\b/i,
      /\bkeep rushing\b/i,
    ],
  },
  { canonical: "resentment", kind: "emotion", patterns: [/\bresent[a-z]*\b/i] },
  { canonical: "frustration", kind: "emotion", patterns: [/\bfrustrat[a-z]*\b/i] },
  { canonical: "disappointment", kind: "emotion", patterns: [/\bdisappoint[a-z]*\b/i] },
];

function normalizeSentence(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

function uniqueStrings(values: string[]) {
  return Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)));
}

export function extractAffectiveMatches(message: string): AffectiveMatch[] {
  const lower = message.toLowerCase();
  const exactMatches = exactEmotionLexicon
    .filter((emotion) => lower.includes(emotion))
    .map((canonical) => ({ canonical, kind: canonical === "напряжение" || canonical === "tension" ? "state" : "emotion" } as AffectiveMatch));
  const patternMatches = affectPatternMap
    .filter(({ patterns }) => patterns.some((pattern) => pattern.test(message)))
    .map(({ canonical, kind }) => ({ canonical, kind } as AffectiveMatch));

  const uniqueKeys = new Set<string>();
  return [...exactMatches, ...patternMatches].filter((match) => {
    const key = `${match.canonical}:${match.kind}`;
    if (uniqueKeys.has(key)) {
      return false;
    }
    uniqueKeys.add(key);
    return true;
  });
}

export function extractCanonicalEmotions(message: string): string[] {
  return uniqueStrings(
    extractAffectiveMatches(message).map((match) => match.canonical),
  );
}

export function classifyAffectivePhrase(text: string): AffectivePhraseKind {
  const normalized = normalizeSentence(text).toLowerCase();

  if (
    normalized.includes("как белка") ||
    normalized.includes("будто") ||
    normalized.includes("словно") ||
    normalized.includes("как будто") ||
    normalized.includes("like a hamster wheel")
  ) {
    return "metaphor";
  }

  const affectiveMatches = extractAffectiveMatches(text);
  if (affectiveMatches.some((match) => match.kind === "emotion")) {
    return "emotion";
  }

  if (affectiveMatches.some((match) => match.kind === "state")) {
    return "state";
  }

  if (
    normalized.includes("несправедлив") ||
    normalized.includes("не хватает времени") ||
    normalized.includes("я не успеваю") ||
    normalized.includes("i am not coping") ||
    normalized.includes("not enough time")
  ) {
    return "interpretation";
  }

  return "unknown";
}
