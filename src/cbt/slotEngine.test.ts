import { describe, expect, it } from "vitest";
import {
  createSlot,
  createSlotMap,
  setSlotValue,
  setSlotCandidate,
  confirmSlot,
  declineSlot,
  markNotApplicable,
  isSlotConfirmed,
  isSlotEmpty,
  getSlotCompleteness,
  getNextUnresolvedSlot,
} from "./slotEngine";

describe("slotEngine", () => {
  it("createSlot defaults to empty status", () => {
    const slot = createSlot<string>();
    expect(slot.status).toBe("empty");
    expect(slot.source).toBe("unknown");
    expect(slot.confidence).toBe(0);
  });

  it("createSlotMap creates slots for all keys", () => {
    const slots = createSlotMap(["a", "b", "c"]);
    expect(Object.keys(slots)).toEqual(["a", "b", "c"]);
    expect(slots.a.status).toBe("empty");
    expect(slots.b.status).toBe("empty");
  });

  it("setSlotValue confirms a slot with value", () => {
    const slots = createSlotMap(["x", "y"]);
    const updated = setSlotValue(slots, "x", "hello");
    expect(updated.x.status).toBe("confirmed");
    expect(updated.x.value).toBe("hello");
    expect(updated.x.confidence).toBe(1);
    expect(updated.x.source).toBe("client");
    expect(updated.x.updatedAt).toBeDefined();
  });

  it("setSlotCandidate marks slot as candidate without overwriting confirmed", () => {
    const slots = createSlotMap(["x"]);
    const confirmed = setSlotValue(slots, "x", "locked");
    const candidate = setSlotCandidate(confirmed, "x", "try");
    expect(candidate.x.value).toBe("locked");
    expect(candidate.x.status).toBe("confirmed");
  });

  it("setSlotCandidate works on empty slot", () => {
    const slots = createSlotMap(["x"]);
    const updated = setSlotCandidate(slots, "x", "maybe", "inferred", 0.6);
    expect(updated.x.status).toBe("candidate");
    expect(updated.x.value).toBe("maybe");
    expect(updated.x.confidence).toBe(0.6);
  });

  it("confirmSlot sets status to confirmed", () => {
    const slots = createSlotMap(["x"]);
    const candidate = setSlotCandidate(slots, "x", "maybe");
    const confirmed = confirmSlot(candidate, "x", "joint");
    expect(confirmed.x.status).toBe("confirmed");
    expect(confirmed.x.source).toBe("joint");
    expect(confirmed.x.confidence).toBe(1);
  });

  it("declineSlot sets status to declined", () => {
    const slots = createSlotMap(["x"]);
    const updated = declineSlot(slots, "x");
    expect(updated.x.status).toBe("declined");
  });

  it("markNotApplicable sets status", () => {
    const slots = createSlotMap(["x"]);
    const updated = markNotApplicable(slots, "x");
    expect(updated.x.status).toBe("not_applicable");
  });

  it("isSlotConfirmed and isSlotEmpty work correctly", () => {
    const slots = createSlotMap(["a", "b", "c"]);
    const confirmed = setSlotValue(slots, "a", "val");
    const declined = declineSlot(confirmed, "b");

    expect(isSlotConfirmed(declined, "a")).toBe(true);
    expect(isSlotConfirmed(declined, "b")).toBe(false);
    expect(isSlotConfirmed(declined, "c")).toBe(false);
    expect(isSlotEmpty(declined, "a")).toBe(false);
    expect(isSlotEmpty(declined, "b")).toBe(false);
    expect(isSlotEmpty(declined, "c")).toBe(true);
  });

  it("getSlotCompleteness counts correctly", () => {
    let slots = createSlotMap(["a", "b", "c", "d"]);
    slots = setSlotValue(slots, "a", "v1");
    slots = setSlotCandidate(slots, "b", "maybe");
    slots = declineSlot(slots, "c");
    // d remains empty

    const { confirmed, total, emptyKeys, candidateKeys } = getSlotCompleteness(slots);
    expect(confirmed).toBe(1);
    expect(total).toBe(4);
    expect(emptyKeys).toEqual(["d"]);
    expect(candidateKeys).toEqual(["b"]);
  });

  it("getNextUnresolvedSlot returns first empty slot", () => {
    let slots = createSlotMap(["a", "b", "c"]);
    slots = setSlotValue(slots, "a", "v1");

    expect(getNextUnresolvedSlot(slots)).toBe("b");
  });

  it("getNextUnresolvedSlot respects requiredKeys", () => {
    let slots = createSlotMap(["a", "b", "c"]);
    slots = setSlotValue(slots, "a", "v1");

    expect(getNextUnresolvedSlot(slots, ["c"])).toBe("c");
    expect(getNextUnresolvedSlot(slots, ["a"])).toBeUndefined();
  });

  it("getNextUnresolvedSlot returns undefined when all slots confirmed", () => {
    let slots = createSlotMap(["a", "b"]);
    slots = setSlotValue(slots, "a", "v1");
    slots = setSlotValue(slots, "b", "v2");

    expect(getNextUnresolvedSlot(slots)).toBeUndefined();
  });
});
