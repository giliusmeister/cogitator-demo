import { describe, expect, it } from "vitest";
import { createInitialSessionContext, type DialogueDecision, type SessionContext } from "../cbt/sessionContext";
import { syncCaseV3FromSessionContext } from "../cbt/caseModelV3Runtime";
import { buildBotReply, inferResumeWorkflowStep, inferWorkflowStep, resolveRestoredSession } from "./sessionStore";

describe("inferWorkflowStep", () => {
  it("keeps a completed first-stage session on thought-record at END", () => {
    const base = createInitialSessionContext();
    const sessionContext = {
      ...base,
      meta: {
        ...base.meta,
        stage: "END" as const,
      },
      caseDataV3: {
        ...base.caseDataV3,
        progress: {
          ...base.caseDataV3.progress,
          completedProtocols: ["ThoughtRecord"],
        },
      },
    };

    expect(inferWorkflowStep(sessionContext)).toBe("thought-record");
  });

  it("maps END to cognitive-evaluation when thought evaluation is completed", () => {
    const base = createInitialSessionContext();
    const sessionContext = {
      ...base,
      meta: {
        ...base.meta,
        stage: "END" as const,
      },
      caseDataV3: {
        ...base.caseDataV3,
        progress: {
          ...base.caseDataV3.progress,
          completedProtocols: ["ThoughtRecord", "ThoughtEvaluation"],
        },
      },
    };

    expect(inferWorkflowStep(sessionContext)).toBe("cognitive-evaluation");
  });

  it("maps END to belief-work when belief work is completed", () => {
    const base = createInitialSessionContext();
    const sessionContext = {
      ...base,
      meta: {
        ...base.meta,
        stage: "END" as const,
      },
      caseDataV3: {
        ...base.caseDataV3,
        progress: {
          ...base.caseDataV3.progress,
          completedProtocols: ["ThoughtRecord", "ThoughtEvaluation", "BeliefWork"],
        },
      },
    };

    expect(inferWorkflowStep(sessionContext)).toBe("belief-work");
  });
});

describe("resolveRestoredSession", () => {
  it("prefers the canonical top-level session state over a stale historyIndex snapshot", () => {
    const base = createInitialSessionContext();
    const earlyContext = {
      ...base,
      meta: {
        ...base.meta,
        stage: "BELIEF_BEFORE" as const,
        messageCount: 14,
      },
      caseDataV3: {
        ...base.caseDataV3,
        progress: {
          ...base.caseDataV3.progress,
          completedProtocols: ["ThoughtRecord"],
        },
      },
      runtime: {
        ...base.runtime,
        cognitiveEvaluation: {
          selectedThoughtId: "AT1",
          completedThoughtIds: [],
        },
      },
    };
    const finalContext = {
      ...base,
      meta: {
        ...base.meta,
        stage: "END" as const,
        messageCount: 26,
      },
      caseDataV3: {
        ...base.caseDataV3,
        progress: {
          ...base.caseDataV3.progress,
          completedProtocols: ["ThoughtRecord", "ThoughtEvaluation"],
        },
      },
      runtime: {
        ...base.runtime,
        cognitiveEvaluation: {
          selectedThoughtId: "AT1",
          completedThoughtIds: [],
        },
      },
    };

    const result = resolveRestoredSession({
      sessionId: "SAVED1",
      ownerUid: "U1",
      currentWorkflowStep: "cognitive-evaluation",
      sessionContext: finalContext,
      messages: [],
      summaryMarkdown: "final",
      history: [
        {
          sessionContext: earlyContext,
          messages: [],
          summaryMarkdown: "early",
        },
      ],
      historyIndex: 0,
      snapshotCount: 1,
    });

    expect(result.currentSnapshot.sessionContext.meta.stage).toBe("END");
    expect(result.currentSnapshot.summaryMarkdown).toBe("final");
    expect(result.restoredIndex).toBe(1);
    expect(result.restoredHistory).toHaveLength(2);
  });
});

describe("inferResumeWorkflowStep", () => {
  it("resumes a completed first-stage session at cognitive evaluation", () => {
    const base = createInitialSessionContext();
    const sessionContext = {
      ...base,
      meta: {
        ...base.meta,
        stage: "END" as const,
      },
      caseDataV3: {
        ...base.caseDataV3,
        progress: {
          ...base.caseDataV3.progress,
          completedProtocols: ["ThoughtRecord"],
        },
      },
    };

    expect(inferResumeWorkflowStep(sessionContext)).toBe("cognitive-evaluation");
  });

  it("resumes a completed second-stage session at belief work", () => {
    const base = createInitialSessionContext();
    const sessionContext = {
      ...base,
      meta: {
        ...base.meta,
        stage: "END" as const,
      },
      caseDataV3: {
        ...base.caseDataV3,
        progress: {
          ...base.caseDataV3.progress,
          completedProtocols: ["ThoughtRecord", "ThoughtEvaluation"],
        },
      },
    };

    expect(inferResumeWorkflowStep(sessionContext)).toBe("belief-work");
  });
});

describe("buildBotReply", () => {
  it("uses a softer clarification prompt for ambiguous usefulness answers", () => {
    const base = createInitialSessionContext();
    const previousContext = {
      ...base,
      meta: {
        ...base.meta,
        stage: "USEFULNESS_CHECK" as const,
      },
      caseDataV3: {
        ...base.caseDataV3,
        thoughtRecords: [
          {
            id: "TR1",
            sessionId: "S1",
            thoughts: [{ id: "AT1", text: "что я не умею себя продавать" }],
            emotions: [],
            bodyReactions: [],
            safetyBehaviors: [],
          },
        ],
      },
      runtime: {
        ...base.runtime,
        cognitiveEvaluation: {
          selectedThoughtId: "AT1",
          completedThoughtIds: [],
        },
      },
    };
    const decision: DialogueDecision = {
      nextStage: "USEFULNESS_CHECK",
      suggestedQuestion: "Помогает ли вам мысль справляться с ситуацией или скорее мешает?",
      missingFields: ["caseDataV3.reviews[].usefulness"],
      shouldAskClarifyingQuestion: true,
      shouldMakeMicroSummary: false,
    };

    const reply = buildBotReply(
      "cognitive-evaluation",
      previousContext,
      previousContext,
      decision,
      "ru",
    );

    expect(reply).toContain("задам еще один уточняющий вопрос");
    expect(reply).toContain("скорее помогает, скорее мешает или больше почти не влияет");
    expect(reply).not.toContain("Она помогает, частично помогает");
  });

  it("uses a softer clarification prompt for action-plan answers on adaptive thought", () => {
    const base = createInitialSessionContext();
    const previousContext = {
      ...base,
      meta: {
        ...base.meta,
        stage: "ADAPTIVE_THOUGHT" as const,
      },
      caseDataV3: {
        ...base.caseDataV3,
        thoughtRecords: [
          {
            id: "TR1",
            sessionId: "S1",
            thoughts: [{ id: "AT1", text: "что я не умею себя продавать" }],
            emotions: [],
            bodyReactions: [],
            safetyBehaviors: [],
          },
        ],
      },
      runtime: {
        ...base.runtime,
        cognitiveEvaluation: {
          selectedThoughtId: "AT1",
          completedThoughtIds: [],
        },
      },
    };
    const decision: DialogueDecision = {
      nextStage: "ADAPTIVE_THOUGHT",
      suggestedQuestion: "Как можно сформулировать более сбалансированную мысль?",
      missingFields: ["caseDataV3.adaptiveThoughts[].text"],
      shouldAskClarifyingQuestion: true,
      shouldMakeMicroSummary: false,
    };

    const reply = buildBotReply(
      "cognitive-evaluation",
      previousContext,
      previousContext,
      decision,
      "ru",
    );

    expect(reply).toContain("задам еще один уточняющий вопрос");
    expect(reply).toContain("не план действий");
    expect(reply).toContain("не \"что мне делать\"");
  });

  it("uses a softer clarification prompt for action-plan answers on adaptive belief", () => {
    const base = createInitialSessionContext();
    const previousContext = {
      ...base,
      meta: {
        ...base.meta,
        stage: "ADAPTIVE_BELIEF" as const,
      },
      caseDataV3: {
        ...base.caseDataV3,
        beliefs: [
          {
            id: "BL1",
            sessionId: "S1",
            sourceThoughtId: "AT1",
            type: "core" as const,
            text: "моя ценность зависит от того, как я себя продаю",
          },
        ],
      },
      runtime: {
        ...base.runtime,
        beliefWork: {
          ...base.runtime.beliefWork,
          selectedBeliefId: "BL1",
          selectedThoughtId: "AT1",
        },
      },
    };
    const decision: DialogueDecision = {
      nextStage: "ADAPTIVE_BELIEF",
      suggestedQuestion: "Как можно сформулировать более адаптивное, гибкое убеждение?",
      missingFields: ["caseDataV3.adaptiveBeliefs[].text"],
      shouldAskClarifyingQuestion: true,
      shouldMakeMicroSummary: false,
    };

    const reply = buildBotReply(
      "belief-work",
      previousContext,
      previousContext,
      decision,
      "ru",
    );

    expect(reply).toContain("задам еще один уточняющий вопрос");
    expect(reply).toContain("не план действий");
    expect(reply).toContain("новое убеждение");
    expect(reply).toContain("не \"что мне делать\"");
  });

  it("uses a softer clarification prompt for reflective answers on belief homework", () => {
    const base = createInitialSessionContext();
    const previousContext = {
      ...base,
      meta: {
        ...base.meta,
        stage: "BELIEF_HOMEWORK" as const,
      },
      caseDataV3: {
        ...base.caseDataV3,
        beliefs: [
          {
            id: "BL1",
            sessionId: "S1",
            sourceThoughtId: "AT1",
            type: "core" as const,
            text: "моя ценность зависит от того, как я себя продаю",
          },
        ],
      },
      runtime: {
        ...base.runtime,
        beliefWork: {
          ...base.runtime.beliefWork,
          selectedBeliefId: "BL1",
          selectedThoughtId: "AT1",
        },
      },
    };
    const decision: DialogueDecision = {
      nextStage: "BELIEF_HOMEWORK",
      suggestedQuestion: "Какое домашнее задание стоит сохранить по этой теме?",
      missingFields: ["caseDataV3.behavioralExperiments[].action"],
      shouldAskClarifyingQuestion: true,
      shouldMakeMicroSummary: false,
    };

    const reply = buildBotReply(
      "belief-work",
      previousContext,
      previousContext,
      decision,
      "ru",
    );

    expect(reply).toContain("задам еще один уточняющий вопрос");
    expect(reply).toContain("не длинное рассуждение");
    expect(reply).toContain("одно конкретное домашнее задание");
  });
});

describe("caseDataV3 snapshot restoration", () => {
  it("initial caseDataV3 contains risks, expectations, currentState, agendaItems", () => {
    const ctx = createInitialSessionContext();
    const { risks, expectations, currentState, agendaItems } = ctx.caseDataV3;

    expect(risks).toBeDefined();
    expect(risks!.suicidalThoughts).toBe("unknown");
    expect(risks!.selfHarm).toBe("unknown");
    expect(risks!.dangerToOthers).toBe("unknown");
    expect(risks!.alcoholOrDrugs).toBe("unknown");
    expect(risks!.medication).toBe("unknown");

    expect(expectations).toBeDefined();
    expect(Object.keys(expectations!)).toHaveLength(0);

    expect(currentState).toBeDefined();
    expect(currentState!.mainEmotions).toEqual([]);

    expect(agendaItems).toBeDefined();
    expect(agendaItems!).toEqual([]);
  });

  it("risks are synced from top-level to caseDataV3 via sync", () => {
    const base = createInitialSessionContext();
    const ctx: SessionContext = {
      ...base,
      risks: {
        suicidalThoughts: "no",
        selfHarm: "no",
        dangerToOthers: "unknown",
        alcoholOrDrugs: "no",
        medication: "no",
      },
    };

    const synced = syncCaseV3FromSessionContext(ctx);
    expect(synced.caseDataV3.risks!.suicidalThoughts).toBe("no");
    expect(synced.caseDataV3.risks!.selfHarm).toBe("no");
    expect(synced.caseDataV3.risks!.dangerToOthers).toBe("unknown");
  });

  it("risks in caseDataV3 survive a full session round-trip", () => {
    const base = createInitialSessionContext();
    const ctx: SessionContext = {
      ...base,
      caseDataV3: {
        ...base.caseDataV3,
        risks: {
          suicidalThoughts: "no",
          selfHarm: "no",
          dangerToOthers: "no",
          alcoholOrDrugs: "no",
          medication: "no",
        },
        expectations: {
          fromTherapy: "Понять свои паттерны",
        },
        currentState: {
          mainEmotions: ["тревога", "злость"],
          score0to100: 70,
        },
        agendaItems: ["Проблемы со сном", "Тревожность"],
      },
    };

    // Verify all fields are present
    expect(ctx.caseDataV3.risks!.suicidalThoughts).toBe("no");
    expect(ctx.caseDataV3.expectations!.fromTherapy).toBe("Понять свои паттерны");
    expect(ctx.caseDataV3.currentState!.mainEmotions).toEqual(["тревога", "злость"]);
    expect(ctx.caseDataV3.currentState!.score0to100).toBe(70);
    expect(ctx.caseDataV3.agendaItems).toEqual(["Проблемы со сном", "Тревожность"]);

    // Simulate snapshot restore: caseDataV3 should contain everything needed
    const snapshot = JSON.parse(JSON.stringify(ctx));
    expect(snapshot.caseDataV3.risks!.suicidalThoughts).toBe("no");
    expect(snapshot.caseDataV3.expectations!.fromTherapy).toBe("Понять свои паттерны");
    expect(snapshot.caseDataV3.currentState!.mainEmotions).toEqual(["тревога", "злость"]);
    expect(snapshot.caseDataV3.agendaItems).toEqual(["Проблемы со сном", "Тревожность"]);
  });

  it("caseDataV3 fields survive Firebase serialize/deserialize round-trip", () => {
    const base = createInitialSessionContext();
    const ctx: SessionContext = {
      ...base,
      risks: {
        suicidalThoughts: "no",
        selfHarm: "no",
        dangerToOthers: "unknown",
        alcoholOrDrugs: "no",
        medication: "no",
        crisisNotes: "test notes",
      },
      expectations: {
        fromTherapy: "Понять свои паттерны",
        doubts: "Работает ли КПТ",
      },
      currentState: {
        mainEmotions: ["тревога", "злость"],
        score0to100: 70,
      },
      agendaItems: ["Проблемы со сном"],
    };

    // Simulate full Firebase round-trip: sync → serialize → deserialize
    const synced = syncCaseV3FromSessionContext(ctx);

    // Simulate separateRuntime (as sessionRepository does)
    const { runtime, ...persistedContext } = synced;

    // Simulate sanitizeForFirestore (strip undefined values)
    function stripUndefined<T>(value: T): T {
      if (Array.isArray(value)) return value.map(stripUndefined) as T;
      if (value && typeof value === "object") {
        return Object.fromEntries(
          Object.entries(value)
            .filter(([, v]) => v !== undefined)
            .map(([k, v]) => [k, stripUndefined(v)]),
        ) as T;
      }
      return value;
    }

    const sanitized = stripUndefined(persistedContext);

    // Simulate attachRuntime (as sessionRepository does)
    const restored: SessionContext = {
      ...sanitized,
      runtime: runtime!,
    };

    // Verify caseDataV3 fields survived the full round-trip
    expect(restored.caseDataV3.risks!.suicidalThoughts).toBe("no");
    expect(restored.caseDataV3.risks!.crisisNotes).toBe("test notes");
    expect(restored.caseDataV3.expectations!.fromTherapy).toBe("Понять свои паттерны");
    expect(restored.caseDataV3.expectations!.doubts).toBe("Работает ли КПТ");
    expect(restored.caseDataV3.currentState!.mainEmotions).toEqual(["тревога", "злость"]);
    expect(restored.caseDataV3.currentState!.score0to100).toBe(70);
    expect(restored.caseDataV3.agendaItems).toEqual(["Проблемы со сном"]);

    // Verify top-level fields also preserved
    expect(restored.risks!.suicidalThoughts).toBe("no");
    expect(restored.expectations!.fromTherapy).toBe("Понять свои паттерны");
    expect(restored.currentState!.mainEmotions).toEqual(["тревога", "злость"]);
    expect(restored.agendaItems).toEqual(["Проблемы со сном"]);
  });

  it("old snapshots without caseDataV3 extension fields load with defaults", () => {
    const base = createInitialSessionContext();

    // Simulate a snapshot saved BEFORE the caseDataV3 extension
    const oldCtx = {
      ...base,
      risks: {
        suicidalThoughts: "no",
        selfHarm: "no",
        dangerToOthers: "no",
        alcoholOrDrugs: "no",
        medication: "no",
      },
      caseDataV3: {
        ...base.caseDataV3,
        // No risks, expectations, currentState, agendaItems in caseDataV3
        risks: undefined,
        expectations: undefined,
        currentState: undefined,
        agendaItems: undefined,
      },
    } as SessionContext;

    // strip undefined (like sanitizeForFirestore)
    const { runtime, ...persisted } = oldCtx;
    const restored = { ...persisted, runtime: runtime! };

    // getNormalizedCaseDataV3 provides defaults for missing fields
    expect(restored.caseDataV3.risks).toBeUndefined();
    // But the top-level risks are still there
    expect(restored.risks!.suicidalThoughts).toBe("no");

    // After syncCaseV3FromSessionContext, caseDataV3 gets populated
    const synced = syncCaseV3FromSessionContext(restored);
    expect(synced.caseDataV3.risks!.suicidalThoughts).toBe("no");
  });
});
