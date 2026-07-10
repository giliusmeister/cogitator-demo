import { describe, expect, it } from "vitest";
import {
  classifyAffectivePhrase,
  extractCanonicalEmotions,
} from "./affectNormalizer";

describe("affectNormalizer", () => {
  it("extracts Russian emotions and states from natural phrasing", () => {
    expect(
      extractCanonicalEmotions("чувство тревоги, отсутствие расслабления"),
    ).toEqual(["тревога", "напряжение"]);
  });

  it("classifies metaphors", () => {
    expect(classifyAffectivePhrase("я бегу как белка в колесе")).toBe("metaphor");
  });

  it("classifies interpretations when the user describes meaning", () => {
    expect(classifyAffectivePhrase("мне не хватает времени")).toBe("interpretation");
  });

  it("classifies rushing-state phrasing as state", () => {
    expect(
      classifyAffectivePhrase("я в выходные нахожусь в состоянии спешки, успеть, все успеть."),
    ).toBe("state");
  });
});
