import { describe, expect, it } from "vitest";
import {
  getSelectedAdaptiveThought,
  getSelectedThoughtReview,
  prepareCognitiveEvaluationContext,
} from "./runtime";
import {
  createInitialLegacySessionContext,
  decideLegacyNextStep,
  extractLegacySessionPatch,
} from "../../dialogue-core/legacySessionRuntime";
import { mergeDeep } from "../../utils/jsonPatch";
import { stripLegacyDuplicationFields, syncCaseV3FromSessionContext } from "../../cbt/caseModelV3Runtime";
import { syncCbtMainEmotions } from "../cbt-intake/runtime";
import { buildCognitiveEvaluationSummary } from "../../utils/summary";

function buildCompletedThoughtRecordContext() {
  let sessionContext = createInitialLegacySessionContext("thought-record");
  const script = [
    "Илья",
    "Меня беспокоят эмоциональные реакции организма когда я слышу что-нибудь про деньги",
    "я копировал данные и увидел файлы с информацией о бюджетах, это было в пятницу на работе",
    "что я не умею себя продавать",
    "злость 60, досада 50",
    "учащается сердцебиение и поднимается давление",
    "я попытался отвлечься и переключить внимание",
    "сердцебиение уменьшилось, позже реакция снова проявляется",
    "нет",
    "устранить соматическую реакцию",
    "план работы с терапевтом",
    "соматические проблемы",
  ];

  let previousPrompt: string | undefined;
  for (const message of script) {
    const patch = extractLegacySessionPatch(
      "thought-record",
      sessionContext,
      message,
      previousPrompt,
      "ru",
    );
    let nextContext = stripLegacyDuplicationFields(mergeDeep(sessionContext, patch));
    const decision = decideLegacyNextStep("thought-record", nextContext, "ru");
    const completedStages =
      decision.nextStage !== nextContext.meta.stage &&
      !nextContext.meta.completedStages.includes(nextContext.meta.stage)
        ? [...nextContext.meta.completedStages, nextContext.meta.stage]
        : nextContext.meta.completedStages;

    sessionContext = stripLegacyDuplicationFields(syncCbtMainEmotions(syncCaseV3FromSessionContext({
      ...nextContext,
      meta: {
        ...nextContext.meta,
        stage: decision.nextStage,
        completedStages,
      },
    })));
    previousPrompt = decision.suggestedQuestion;
  }

  return sessionContext;
}

function createCognitiveEvaluationHarness() {
  let sessionContext = prepareCognitiveEvaluationContext(buildCompletedThoughtRecordContext());

  return {
    send(userText: string) {
      const previousStage = sessionContext.meta.stage;
      const patch = extractLegacySessionPatch(
        "cognitive-evaluation",
        sessionContext,
        userText,
        undefined,
        "ru",
      );
      let nextContext = stripLegacyDuplicationFields(mergeDeep(sessionContext, patch));
      const decision = decideLegacyNextStep("cognitive-evaluation", nextContext, "ru");
      const completedStages =
        decision.nextStage !== nextContext.meta.stage &&
        !nextContext.meta.completedStages.includes(nextContext.meta.stage)
          ? [...nextContext.meta.completedStages, nextContext.meta.stage]
          : nextContext.meta.completedStages;

      sessionContext = {
        ...nextContext,
        meta: {
          ...nextContext.meta,
          stage: decision.nextStage,
          completedStages,
        },
      };

      return {
        previousStage,
        decision,
        sessionContext,
      };
    },
    run(script: string[]) {
      const turns = script.map((message) => this.send(message));
      return {
        turns,
        sessionContext,
      };
    },
    get sessionContext() {
      return sessionContext;
    },
  };
}

describe("cognitive evaluation dialogue regressions", () => {
  it("completes a full single-thought evaluation cycle and stores the review", () => {
    const harness = createCognitiveEvaluationHarness();
    const result = harness.run([
      "90",
      "я правда увидел бюджеты и у меня есть опыт, что тема денег меня задевает",
      "сам факт файлов с бюджетами не означает, что я ничего не стою",
      "это могло задеть мою чувствительную тему, а не доказать, что я плохой специалист",
      "я бы сказал знакомому, что один триггер не определяет его ценность",
      "эта мысль в основном мешает",
      "тема денег меня триггерит, но это не доказывает, что я ничего не стою",
      "70",
      "45",
      "злость 35, досада 25",
    ]);

    const finalContext = result.sessionContext;
    const review = getSelectedThoughtReview(finalContext);
    const adaptiveThought = getSelectedAdaptiveThought(finalContext);

    expect(result.turns[0]?.previousStage).toBe("BELIEF_BEFORE");
    expect(finalContext.meta.stage).toBe("END");
    expect(review).toBeDefined();
    expect(review).toMatchObject({
      beliefOriginalBefore: 90,
      evidenceFor: ["я правда увидел бюджеты и у меня есть опыт, что тема денег меня задевает"],
      evidenceAgainst: ["сам факт файлов с бюджетами не означает, что я ничего не стою"],
      alternativeExplanations: ["это могло задеть мою чувствительную тему, а не доказать, что я плохой специалист"],
      distancingAnswer: "я бы сказал знакомому, что один триггер не определяет его ценность",
      usefulness: "hinders",
      beliefOriginalAfter: 45,
    });
    expect(review?.emotionShift).toEqual([
      { emotion: "злость", before0to100: 60, after0to100: 35 },
      { emotion: "досада", before0to100: 50, after0to100: 25 },
    ]);
    expect(adaptiveThought).toMatchObject({
      text: "тема денег меня триггерит, но это не доказывает, что я ничего не стою",
      belief0to100: 70,
    });
    expect(finalContext.caseDataV3.progress.completedProtocols).toContain("ThoughtEvaluation");
  });

  it("treats neutral usefulness phrasing as a valid answer without repeating the step", () => {
    const harness = createCognitiveEvaluationHarness();

    harness.run([
      "90",
      "я правда увидел бюджеты и у меня есть опыт, что тема денег меня задевает",
      "сам факт файлов с бюджетами не означает, что я ничего не стою",
      "это могло задеть мою чувствительную тему, а не доказать, что я плохой специалист",
      "я бы сказал знакомому, что один триггер не определяет его ценность",
    ]);

    const turn = harness.send("это скорее констатация факта, не помогает и не мешает");
    const review = getSelectedThoughtReview(turn.sessionContext);

    expect(turn.previousStage).toBe("USEFULNESS_CHECK");
    expect(turn.decision.nextStage).toBe("ADAPTIVE_THOUGHT");
    expect(review?.usefulness).toBe("neutral");
  });

  it("can restart cognitive evaluation from the beginning without jumping to END after the first answer", () => {
    const completedContext = createCognitiveEvaluationHarness().run([
      "90",
      "я правда увидел бюджеты и у меня есть опыт, что тема денег меня задевает",
      "сам факт файлов с бюджетами не означает, что я ничего не стою",
      "это могло задеть мою чувствительную тему, а не доказать, что я плохой специалист",
      "я бы сказал знакомому, что один триггер не определяет его ценность",
      "эта мысль в основном мешает",
      "тема денег меня триггерит, но это не доказывает, что я ничего не стою",
      "70",
      "45",
      "злость 35, досада 25",
    ]).sessionContext;

    let restartedContext = prepareCognitiveEvaluationContext(completedContext, {
      resetSelectedThought: true,
    });
    const patch = extractLegacySessionPatch(
      "cognitive-evaluation",
      restartedContext,
      "70",
      undefined,
      "ru",
    );
    restartedContext = stripLegacyDuplicationFields(mergeDeep(restartedContext, patch));
    const decision = decideLegacyNextStep("cognitive-evaluation", restartedContext, "ru");

    expect(restartedContext.meta.stage).toBe("BELIEF_BEFORE");
    expect(decision.nextStage).toBe("EVIDENCE_FOR");
    expect(getSelectedThoughtReview(restartedContext)?.beliefOriginalBefore).toBe(70);
  });

  it("does not accept an action plan as an adaptive thought", () => {
    const harness = createCognitiveEvaluationHarness();

    harness.run([
      "90",
      "я правда увидел бюджеты и у меня есть опыт, что тема денег меня задевает",
      "сам факт файлов с бюджетами не означает, что я ничего не стою",
      "это могло задеть мою чувствительную тему, а не доказать, что я плохой специалист",
      "я бы сказал знакомому, что один триггер не определяет его ценность",
      "эта мысль в основном мешает",
    ]);

    const turn = harness.send("нужно формировать правильные подкрепляющие реакции и доносить это до окружающих");

    expect(turn.previousStage).toBe("ADAPTIVE_THOUGHT");
    expect(turn.decision.nextStage).toBe("ADAPTIVE_THOUGHT");
    expect(getSelectedAdaptiveThought(turn.sessionContext)?.text).toBe("");
  });

  it("keeps the cognitive part of a hybrid adaptive-thought answer and drops the action-plan tail", () => {
    const harness = createCognitiveEvaluationHarness();

    harness.run([
      "90",
      "я правда увидел бюджеты и у меня есть опыт, что тема денег меня задевает",
      "сам факт файлов с бюджетами не означает, что я ничего не стою",
      "это могло задеть мою чувствительную тему, а не доказать, что я плохой специалист",
      "я бы сказал знакомому, что один триггер не определяет его ценность",
      "эта мысль в основном мешает",
    ]);

    const turn = harness.send("это не доказывает, что я не умею себя продавать, а дальше мне нужно спокойнее доносить ценность своей работы");

    expect(turn.previousStage).toBe("ADAPTIVE_THOUGHT");
    expect(turn.decision.nextStage).toBe("BELIEF_ADAPTIVE");
    expect(getSelectedAdaptiveThought(turn.sessionContext)?.text).toBe(
      "это не доказывает, что я не умею себя продавать",
    );
  });

  it("shows a summary note when adaptive thought was auto-trimmed from a longer answer", () => {
    const harness = createCognitiveEvaluationHarness();

    const finalContext = harness.run([
      "90",
      "я правда увидел бюджеты и у меня есть опыт, что тема денег меня задевает",
      "сам факт файлов с бюджетами не означает, что я ничего не стою",
      "это могло задеть мою чувствительную тему, а не доказать, что я плохой специалист",
      "я бы сказал знакомому, что один триггер не определяет его ценность",
      "эта мысль в основном мешает",
      "это не доказывает, что я не умею себя продавать, а дальше мне нужно спокойнее доносить ценность своей работы",
      "70",
      "45",
      "злость 35, досада 25",
    ]).sessionContext;

    const summary = buildCognitiveEvaluationSummary(finalContext, "ru");

    expect(summary).toContain("пометка: автоматически выделено из более длинного ответа");
  });
});
