import { describe, expect, it } from "vitest";
import {
  createEmptySlotState,
  getSlotCompleteness,
  markSlotFilled,
  markSlotPartial,
  updateSlot,
  isSlotFilled,
  isSlotEmpty,
  allSlotsFilled,
  isIntakeComplete,
} from "./slotModel";

describe("slotModel", () => {
  it("creates empty slot state with all 6 slots", () => {
    const state = createEmptySlotState();
    expect(Object.keys(state.slots)).toEqual([
      "situation", "thought", "emotion", "body", "behavior", "consequences",
    ]);
  });

  it("all slots start as empty", () => {
    const state = createEmptySlotState();
    expect(isSlotEmpty(state, "situation")).toBe(true);
    expect(isSlotEmpty(state, "thought")).toBe(true);
    expect(isSlotEmpty(state, "emotion")).toBe(true);
    expect(isSlotEmpty(state, "body")).toBe(true);
    expect(isSlotEmpty(state, "behavior")).toBe(true);
    expect(isSlotEmpty(state, "consequences")).toBe(true);
  });

  it("markSlotFilled updates status to filled", () => {
    const state = createEmptySlotState();
    const next = markSlotFilled(state, "emotion");
    expect(next.slots.emotion.status).toBe("filled");
    expect(next.slots.emotion.provenance).toBe("reported");
    expect(isSlotFilled(next, "emotion")).toBe(true);
  });

  it("markSlotPartial does not overwrite filled", () => {
    const state = createEmptySlotState();
    const filled = markSlotFilled(state, "emotion");
    const partial = markSlotPartial(filled, "emotion");
    expect(partial.slots.emotion.status).toBe("filled");
  });

  it("markSlotPartial sets partial when empty", () => {
    const state = createEmptySlotState();
    const next = markSlotPartial(state, "emotion");
    expect(next.slots.emotion.status).toBe("partial");
  });

  it("updateSlot adds raw statement", () => {
    const state = createEmptySlotState();
    const next = updateSlot(state, "thought", {
      addRawStatement: { text: "я не справлюсь", kind: "thought-like" },
    });
    expect(next.slots.thought.rawStatements).toEqual([
      { text: "я не справлюсь", kind: "thought-like" },
    ]);
  });

  it("updateSlot appends multiple raw statements", () => {
    const state = createEmptySlotState();
    let next = updateSlot(state, "emotion", {
      addRawStatement: { text: "тревога", kind: "emotion" },
    });
    next = updateSlot(next, "emotion", {
      addRawStatement: { text: "злость", kind: "emotion" },
    });
    expect(next.slots.emotion.rawStatements).toEqual([
      { text: "тревога", kind: "emotion" },
      { text: "злость", kind: "emotion" },
    ]);
  });

  it("getSlotCompleteness counts filled and empty", () => {
    const state = createEmptySlotState();
    const next = markSlotFilled(markSlotFilled(state, "emotion"), "body");
    const { filled, empty } = getSlotCompleteness(next);
    expect(filled).toBe(2);
    expect(empty).toEqual(["situation", "thought", "behavior", "consequences"]);
  });

  it("allSlotsFilled returns true when all filled", () => {
    let state = createEmptySlotState();
    for (const id of ["situation", "thought", "emotion", "body", "behavior", "consequences"] as const) {
      state = markSlotFilled(state, id);
    }
    expect(allSlotsFilled(state)).toBe(true);
  });

  it("allSlotsFilled returns false when any empty", () => {
    const state = createEmptySlotState();
    expect(allSlotsFilled(state)).toBe(false);
  });

  it("isIntakeComplete requires all required slots filled", () => {
    let state = createEmptySlotState();
    for (const id of ["situation", "emotion", "body", "behavior", "consequences"] as const) {
      state = markSlotFilled(state, id);
    }
    expect(isIntakeComplete(state)).toBe(false);

    state = markSlotFilled(state, "thought");
    expect(isIntakeComplete(state)).toBe(true);
  });
});
