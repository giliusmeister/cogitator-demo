import { describe, expect, it } from "vitest";
import {
  asRecord,
  maybeRepairMojibake,
  normalizeBoolean,
  normalizeStringArray,
  normalizeText,
  normalizeWhitespace,
  stringFromLabeledObject,
  uniqueStrings,
} from "./normalize";

describe("normalizeWhitespace", () => {
  it("trims and collapses whitespace", () => {
    expect(normalizeWhitespace("  hello   world  ")).toBe("hello world");
  });

  it("handles tabs and newlines", () => {
    expect(normalizeWhitespace("hello\t\n  world")).toBe("hello world");
  });

  it("returns empty string for whitespace-only input", () => {
    expect(normalizeWhitespace("   ")).toBe("");
  });
});

describe("asRecord", () => {
  it("returns the object for plain objects", () => {
    expect(asRecord({ a: 1 })).toEqual({ a: 1 });
  });

  it("returns undefined for arrays", () => {
    expect(asRecord([1, 2])).toBeUndefined();
  });

  it("returns undefined for primitives", () => {
    expect(asRecord("hello")).toBeUndefined();
    expect(asRecord(42)).toBeUndefined();
    expect(asRecord(null)).toBeUndefined();
    expect(asRecord(undefined)).toBeUndefined();
  });
});

describe("normalizeText", () => {
  it("returns trimmed string for valid input", () => {
    expect(normalizeText("  hello  ")).toBe("hello");
  });

  it("returns undefined for non-string input", () => {
    expect(normalizeText(42)).toBeUndefined();
    expect(normalizeText(null)).toBeUndefined();
    expect(normalizeText(undefined)).toBeUndefined();
  });

  it("returns undefined for empty string", () => {
    expect(normalizeText("")).toBeUndefined();
    expect(normalizeText("   ")).toBeUndefined();
  });
});

describe("normalizeBoolean", () => {
  it("returns boolean as-is", () => {
    expect(normalizeBoolean(true, false)).toBe(true);
    expect(normalizeBoolean(false, true)).toBe(false);
  });

  it("parses string booleans", () => {
    expect(normalizeBoolean("true", false)).toBe(true);
    expect(normalizeBoolean("yes", false)).toBe(true);
    expect(normalizeBoolean("1", false)).toBe(true);
    expect(normalizeBoolean("да", false)).toBe(true);
    expect(normalizeBoolean("false", true)).toBe(false);
    expect(normalizeBoolean("no", true)).toBe(false);
    expect(normalizeBoolean("0", true)).toBe(false);
    expect(normalizeBoolean("нет", true)).toBe(false);
  });

  it("returns fallback for unknown values", () => {
    expect(normalizeBoolean("maybe", false)).toBe(false);
    expect(normalizeBoolean("maybe", true)).toBe(true);
    expect(normalizeBoolean(42, false)).toBe(false);
  });
});

describe("stringFromLabeledObject", () => {
  it("extracts from name field", () => {
    expect(stringFromLabeledObject({ name: "test" })).toBe("test");
  });

  it("extracts from label field", () => {
    expect(stringFromLabeledObject({ label: "test" })).toBe("test");
  });

  it("extracts from text field", () => {
    expect(stringFromLabeledObject({ text: "test" })).toBe("test");
  });

  it("prefers name over label", () => {
    expect(stringFromLabeledObject({ name: "first", label: "second" })).toBe("first");
  });

  it("returns undefined for non-objects", () => {
    expect(stringFromLabeledObject("hello")).toBeUndefined();
    expect(stringFromLabeledObject(null)).toBeUndefined();
  });
});

describe("normalizeStringArray", () => {
  it("wraps a single string", () => {
    expect(normalizeStringArray("hello")).toEqual(["hello"]);
  });

  it("normalizes an array of strings", () => {
    expect(normalizeStringArray(["  hello  ", "world"])).toEqual(["hello", "world"]);
  });

  it("handles array of labeled objects", () => {
    expect(normalizeStringArray([{ name: "a" }, { text: "b" }])).toEqual(["a", "b"]);
  });

  it("handles object with boolean values", () => {
    expect(normalizeStringArray({ yes: true, no: false })).toEqual(["yes"]);
  });

  it("handles object with keyword values", () => {
    expect(normalizeStringArray({ risk: "yes", none: "no" })).toEqual(["risk"]);
  });

  it("returns empty array for non-recognizable input", () => {
    expect(normalizeStringArray(42)).toEqual([]);
    expect(normalizeStringArray(null)).toEqual([]);
  });
});

describe("uniqueStrings", () => {
  it("removes duplicates and trims", () => {
    expect(uniqueStrings(["  a  ", "b", "a", " c "])).toEqual(["a", "b", "c"]);
  });

  it("filters empty strings", () => {
    expect(uniqueStrings(["a", "", "  ", "b"])).toEqual(["a", "b"]);
  });

  it("returns empty array for empty input", () => {
    expect(uniqueStrings([])).toEqual([]);
  });
});

describe("maybeRepairMojibake", () => {
  it("returns clean text as-is", () => {
    expect(maybeRepairMojibake("hello world")).toBe("hello world");
  });

  it("trims whitespace", () => {
    expect(maybeRepairMojibake("  hello  ")).toBe("hello");
  });
});
