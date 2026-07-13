import { describe, expect, it } from "vitest";
import { createInitialSessionContext } from "./sessionContext";
import { extractSlotStateUpdate } from "../dialogues/cbt-intake/runtime";
import { isSlotFilled, isSlotEmpty } from "./slotModel";
import type { SessionStage } from "./stages";

function withStage(stage: SessionStage) {
  return {
    ...createInitialSessionContext(),
    meta: {
      ...createInitialSessionContext().meta,
      stage,
    },
  };
}

describe("extractSlotStateUpdate", () => {
  it("fills situation slot when on EPISODE_SELECTION", () => {
    const ctx = withStage("EPISODE_SELECTION");
    const next = extractSlotStateUpdate(ctx, "вчера на работе коллега сказал мне резкую фразу");
    expect(isSlotFilled(next, "situation")).toBe(true);
  });

  it("fills thought slot when thought is detected", () => {
    const ctx = withStage("CBT_THOUGHT");
    const next = extractSlotStateUpdate(ctx, "что я опять не справлюсь");
    expect(isSlotFilled(next, "thought")).toBe(true);
    expect(next.slots.thought.rawStatements[0].kind).toBe("thought-like");
  });

  it("fills emotion slot when emotions detected", () => {
    const ctx = withStage("CBT_EMOTION");
    const next = extractSlotStateUpdate(ctx, "тревога 70, злость 50");
    expect(isSlotFilled(next, "emotion")).toBe(true);
  });

  it("fills body slot when body reactions detected", () => {
    const ctx = withStage("CBT_BODY");
    const next = extractSlotStateUpdate(ctx, "сердце колотилось и давление поднялось");
    expect(isSlotFilled(next, "body")).toBe(true);
  });

  it("fills body slot for 'не замечала' response", () => {
    const ctx = withStage("CBT_BODY");
    const next = extractSlotStateUpdate(ctx, "не замечала");
    expect(isSlotFilled(next, "body")).toBe(true);
  });

  it("fills behavior slot when behavior detected", () => {
    const ctx = withStage("CBT_BEHAVIOR");
    const next = extractSlotStateUpdate(ctx, "я попытался отвлечься и переключиться");
    expect(isSlotFilled(next, "behavior")).toBe(true);
  });

  it("fills consequences slot when consequences detected", () => {
    const ctx = withStage("CBT_CONSEQUENCES");
    const next = extractSlotStateUpdate(ctx, "стало легче, но потом снова вернулось");
    expect(isSlotFilled(next, "consequences")).toBe(true);
  });

  it("detects multiple slots from mixed answer", () => {
    const ctx = withStage("CBT_THOUGHT");
    const next = extractSlotStateUpdate(ctx, "тревога 70, сжалось в груди, я попытался отвлечься");
    expect(isSlotFilled(next, "emotion")).toBe(true);
    expect(isSlotFilled(next, "body")).toBe(true);
    expect(isSlotFilled(next, "behavior")).toBe(true);
  });

  it("does not overwrite already filled slots", () => {
    const ctx = withStage("CBT_THOUGHT");
    const first = extractSlotStateUpdate(ctx, "что я не справлюсь");
    expect(isSlotFilled(first, "thought")).toBe(true);

    const ctxWithSlot = {
      ...ctx,
      runtime: {
        ...ctx.runtime,
        intake: {
          ...ctx.runtime.intake,
          slotState: first,
        },
      },
    };
    const second = extractSlotStateUpdate(ctxWithSlot, "тревога 70");
    expect(isSlotFilled(second, "thought")).toBe(true);
    expect(isSlotFilled(second, "emotion")).toBe(true);
  });
});
