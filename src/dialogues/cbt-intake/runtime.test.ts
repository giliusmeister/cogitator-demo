import { describe, expect, it } from "vitest";
import { createInitialSessionContext } from "../../cbt/sessionContext";
import { deriveCaseDuplicationReadModel } from "../../cbt/caseModelV3Runtime";
import { createEmptySlotState } from "../../cbt/slotModel";
import { getCbtMissingFields } from "./missingFields";
import { extractLocalCbtPatch } from "./runtime";

function withStage(stage: ReturnType<typeof createInitialSessionContext>["meta"]["stage"]) {
  return {
    ...createInitialSessionContext(),
    meta: {
      ...createInitialSessionContext().meta,
      stage,
    },
  };
}

describe("cbt intake runtime", () => {
  it("stores raw metaphor statements when an automatic thought is not yet available", () => {
    const sessionContext = withStage("CBT_THOUGHT");

    const next = extractLocalCbtPatch(
      sessionContext,
      "бегу как белка в колесе",
    );

    expect(next.runtime?.intake.rawStatements).toEqual([
      {
        text: "бегу как белка в колесе",
        kind: "metaphor",
      },
    ]);
    expect(next.runtime?.intake.thoughtStatus).toBe("unknown");
  });

  it("accepts emotion-like phrases during the emotion stage", () => {
    const sessionContext = withStage("CBT_EMOTION");

    const next = extractLocalCbtPatch(
      sessionContext,
      "чувство тревоги, отсутствие расслабления",
    );

    const emotions = deriveCaseDuplicationReadModel({
      ...sessionContext,
      ...next,
    }).recentEpisode.emotions;

    expect(emotions).toEqual([
      { name: "тревога", intensity0to100: undefined },
      { name: "напряжение", intensity0to100: undefined },
    ]);
  });

  it("does not block progress when thought search is deferred", () => {
    const sessionContext = {
      ...withStage("CBT_THOUGHT"),
      runtime: {
        ...createInitialSessionContext().runtime,
        intake: {
          thoughtInquiryCount: 2,
          thoughtStatus: "deferred" as const,
          rawStatements: [
            {
              text: "бегу как белка в колесе",
              kind: "metaphor" as const,
            },
          ],
          slotState: createEmptySlotState(),
        },
      },
    };

    expect(getCbtMissingFields(sessionContext, "CBT_THOUGHT")).toEqual([]);
  });

  it("keeps multiple emotions unresolved when the client gives one bare score", () => {
    const base = createInitialSessionContext();
    const sessionContext = {
      ...withStage("CBT_EMOTION"),
      currentState: {
        ...base.currentState,
        mainEmotions: ["тревога", "напряжение"],
      },
      caseDataV3: {
        ...base.caseDataV3,
        sessions: [{ id: "S1", completedProtocols: [] }],
        thoughtRecords: [{
          id: "TR1",
          sessionId: "S1",
          problemId: "PR1",
          thoughts: [],
          emotions: [
            { id: "EM1", emotion: "тревога" },
            { id: "EM2", emotion: "напряжение" },
          ],
          bodyReactions: [],
          safetyBehaviors: [],
        }],
      },
    };

    const next = extractLocalCbtPatch(sessionContext, "50");
    const merged = {
      ...sessionContext,
      ...next,
    };
    const emotions = deriveCaseDuplicationReadModel(merged).recentEpisode.emotions;

    expect(emotions).toEqual([
      { name: "тревога", intensity0to100: undefined },
      { name: "напряжение", intensity0to100: undefined },
    ]);
    expect(merged.runtime.intake.emotionClarificationNeeded).toBe(true);
  });
});
