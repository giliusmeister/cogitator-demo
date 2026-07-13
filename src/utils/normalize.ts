export type JsonRecord = Record<string, unknown>;

export function asRecord(value: unknown): JsonRecord | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as JsonRecord)
    : undefined;
}

export function normalizeWhitespace(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

export function maybeRepairMojibake(value: string): string {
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

export function normalizeText(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }

  const normalized = maybeRepairMojibake(value);
  return normalized.length > 0 ? normalized : undefined;
}

export function normalizeBoolean(value: unknown, fallback: boolean): boolean {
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

export function stringFromLabeledObject(value: unknown): string | undefined {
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

export function normalizeStringArray(value: unknown): string[] {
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

export function uniqueStrings(values: string[]): string[] {
  return Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)));
}
