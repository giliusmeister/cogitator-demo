function normalizeSentence(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

function uniqueStrings(values: string[]) {
  return Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)));
}

function splitClauses(value: string) {
  return value
    .split(/[;,]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function normalizeEmotionNames(emotionNames: string[]) {
  return uniqueStrings(emotionNames.map((item) => item.toLowerCase()));
}

function stripThoughtPrefix(value: string) {
  const normalized = value.trim();
  const lower = normalized.toLowerCase();

  for (const prefix of ["?????", "?????", "thought", "thoughts"]) {
    if (lower.startsWith(prefix)) {
      return normalized.slice(prefix.length).replace(/^\s*[:\-]\s*/, "").trim();
    }
  }

  return normalized;
}

function isEmotionOnlyClause(clause: string, emotionNames: string[]) {
  const normalizedClause = clause.toLowerCase();
  if (!normalizedClause) {
    return false;
  }

  const knownEmotions = normalizeEmotionNames(emotionNames);
  if (knownEmotions.length === 0) {
    return false;
  }

  return knownEmotions.some((emotion) => normalizedClause.includes(emotion));
}

export function sanitizeAutomaticThoughtCandidate(thought: string, emotionNames: string[] = []) {
  let normalized = stripThoughtPrefix(normalizeSentence(thought));
  const clauses = splitClauses(normalized);

  if (clauses.length > 1) {
    const lastClause = clauses[clauses.length - 1];
    if (isEmotionOnlyClause(lastClause, emotionNames) && lastClause.length <= 80) {
      normalized = clauses.slice(0, -1).join(", ");
    }
  }

  return normalized.trim().replace(/[,:;\-]\s*$/u, "").trim();
}

export function sanitizeAutomaticThoughts(thoughts: string[], emotionNames: string[] = []) {
  return uniqueStrings(
    thoughts
      .map((item) => sanitizeAutomaticThoughtCandidate(normalizeSentence(item), emotionNames))
      .filter(Boolean),
  );
}
