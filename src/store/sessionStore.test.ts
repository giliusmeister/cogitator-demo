import { describe, expect, it } from "vitest";
import { createInitialSessionContext, type DialogueDecision } from "../cbt/sessionContext";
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
