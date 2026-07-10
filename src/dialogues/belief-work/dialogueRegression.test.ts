import { describe, expect, it } from "vitest";
import {
  getBeliefAlternativesAttemptCount,
  getBeliefAdvantagesAttemptCount,
  getBeliefEvidenceAgainstAttemptCount,
  getBeliefEvidenceForAttemptCount,
  getBeliefConfidenceAfterAttemptCount,
  getBeliefConfidenceBeforeAttemptCount,
  getBeliefDisadvantagesAttemptCount,
  getDownwardArrowAttemptCount,
  getBeliefTextAttemptCount,
  getSelectedAdaptiveBelief,
  getSelectedBelief,
  getSelectedBeliefHomework,
  getSelectedBeliefReview,
  getSelectedDownwardArrow,
  isSelectedBeliefTypeConfirmed,
  prepareBeliefWorkContext,
} from "./runtime";
import {
  createInitialLegacySessionContext,
  decideLegacyNextStep,
  extractLegacySessionPatch,
} from "../../dialogue-core/legacySessionRuntime";
import { mergeDeep } from "../../utils/jsonPatch";
import { stripLegacyDuplicationFields, syncCaseV3FromSessionContext } from "../../cbt/caseModelV3Runtime";
import { syncCbtMainEmotions } from "../cbt-intake/runtime";
import { prepareCognitiveEvaluationContext } from "../cognitive-evaluation/runtime";
import { buildBeliefWorkSummary } from "../../utils/summary";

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
    const nextContext = stripLegacyDuplicationFields(mergeDeep(sessionContext, patch));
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

function buildCompletedCognitiveEvaluationContext() {
  let sessionContext = prepareCognitiveEvaluationContext(buildCompletedThoughtRecordContext());
  const script = [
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
  ];

  for (const message of script) {
    const patch = extractLegacySessionPatch(
      "cognitive-evaluation",
      sessionContext,
      message,
      undefined,
      "ru",
    );
    const nextContext = stripLegacyDuplicationFields(mergeDeep(sessionContext, patch));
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
  }

  return sessionContext;
}

function createBeliefWorkHarness() {
  let sessionContext = prepareBeliefWorkContext(buildCompletedCognitiveEvaluationContext());

  return {
    send(userText: string) {
      const previousStage = sessionContext.meta.stage;
      const patch = extractLegacySessionPatch(
        "belief-work",
        sessionContext,
        userText,
        undefined,
        "ru",
      );
      const nextContext = stripLegacyDuplicationFields(mergeDeep(sessionContext, patch));
      const decision = decideLegacyNextStep("belief-work", nextContext, "ru");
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

describe("belief work dialogue regressions", () => {
  it("completes a full belief-work cycle and stores belief artifacts", () => {
    const harness = createBeliefWorkHarness();
    const result = harness.run([
      "Если это правда, то мне всегда будет трудно говорить о деньгах.\nЭто означает, что со мной что-то не так.\nСамое плохое в этом - что меня будут недооценивать.\nЭто говорит обо мне, что я недостаточно ценный специалист.",
      "Моя ценность как специалиста зависит от того, насколько хорошо я умею себя продавать.",
      "глубинное",
      "85",
      "в компаниях часто замечают тех, кто умеет себя продвигать; мне правда сложно говорить о деньгах",
      "мои навыки не исчезают, даже если мне неловко говорить о деньгах; коллеги ценят мою работу",
      "умение говорить о деньгах - это навык, а не мера моей ценности",
      "это заставляет меня стараться и быть внимательнее",
      "я чаще тревожусь и обесцениваю себя",
      "Моя ценность как специалиста не сводится к умению себя продавать, и этот навык можно развивать.",
      "60",
      "40",
      "замечать ситуации, где мою работу ценят независимо от самопрезентации",
    ]);

    const finalContext = result.sessionContext;
    const arrow = getSelectedDownwardArrow(finalContext);
    const belief = getSelectedBelief(finalContext);
    const review = getSelectedBeliefReview(finalContext);
    const adaptiveBelief = getSelectedAdaptiveBelief(finalContext);
    const homework = getSelectedBeliefHomework(finalContext);

    expect(result.turns[0]?.previousStage).toBe("DOWNWARD_ARROW");
    expect(finalContext.meta.stage).toBe("END");
    expect(arrow?.steps).toEqual([
      {
        question: "Если это правда, что тогда?",
        answer: "Если это правда, то мне всегда будет трудно говорить о деньгах.",
      },
      {
        question: "Что это означает?",
        answer: "Это означает, что со мной что-то не так.",
      },
      {
        question: "Что в этом самого плохого?",
        answer: "Самое плохое в этом - что меня будут недооценивать.",
      },
      {
        question: "Что это говорит о вас?",
        answer: "Это говорит обо мне, что я недостаточно ценный специалист.",
      },
    ]);
    expect(belief).toMatchObject({
      text: "Моя ценность как специалиста зависит от того, насколько хорошо я умею себя продавать.",
      type: "core",
      confidence0to100: 85,
    });
    expect(review).toMatchObject({
      confidenceBefore: 85,
      evidenceFor: [
        "в компаниях часто замечают тех, кто умеет себя продвигать",
        "мне правда сложно говорить о деньгах",
      ],
      evidenceAgainst: [
        "мои навыки не исчезают, даже если мне неловко говорить о деньгах",
        "коллеги ценят мою работу",
      ],
      alternativeExplanations: [
        "умение говорить о деньгах - это навык, а не мера моей ценности",
      ],
      advantages: ["это заставляет меня стараться и быть внимательнее"],
      disadvantages: ["я чаще тревожусь и обесцениваю себя"],
      confidenceAfter: 40,
    });
    expect(adaptiveBelief).toMatchObject({
      text: "Моя ценность как специалиста не сводится к умению себя продавать, и этот навык можно развивать.",
      confidence0to100: 60,
    });
    expect(homework).toMatchObject({
      kind: "observation",
      action: "замечать ситуации, где мою работу ценят независимо от самопрезентации",
    });
    expect(finalContext.caseDataV3.progress.completedProtocols).toContain("BeliefWork");
  });

  it("keeps belief type stage active until the user gives a recognizable type", () => {
    const harness = createBeliefWorkHarness();

    harness.send(
      "Если это правда, то мне всегда будет трудно говорить о деньгах.\nЭто означает, что со мной что-то не так.\nСамое плохое в этом - что меня будут недооценивать.\nЭто говорит обо мне, что я недостаточно ценный специалист.",
    );
    harness.send("Моя ценность как специалиста зависит от того, насколько хорошо я умею себя продавать.");

    const ambiguous = harness.send("это что-то очень важное для меня, но я не знаю какой это тип");
    expect(ambiguous.previousStage).toBe("BELIEF_TYPE");
    expect(ambiguous.sessionContext.meta.stage).toBe("BELIEF_TYPE");
    expect(getSelectedBelief(ambiguous.sessionContext)?.type).toBe("intermediate");
    expect(isSelectedBeliefTypeConfirmed(ambiguous.sessionContext)).toBe(false);

    const resolved = harness.send("глубинное убеждение");
    expect(resolved.previousStage).toBe("BELIEF_TYPE");
    expect(resolved.sessionContext.meta.stage).toBe("BELIEF_CONFIDENCE_BEFORE");
    expect(getSelectedBelief(resolved.sessionContext)?.type).toBe("core");
    expect(isSelectedBeliefTypeConfirmed(resolved.sessionContext)).toBe(true);
  });

  it("switches to a softer clarifying prompt after an unclear belief type answer", () => {
    const harness = createBeliefWorkHarness();

    harness.send(
      "Если это правда, то мне всегда будет трудно говорить о деньгах.\nЭто означает, что со мной что-то не так.\nСамое плохое в этом - что меня будут недооценивать.\nЭто говорит обо мне, что я недостаточно ценный специалист.",
    );
    const beliefTextTurn = harness.send("Моя ценность как специалиста зависит от того, насколько хорошо я умею себя продавать.");
    const unclearTurn = harness.send("мне пока трудно это различить");

    expect(beliefTextTurn.decision.suggestedQuestion).toContain("промежуточное или уже на глубинное");
    expect(unclearTurn.sessionContext.meta.stage).toBe("BELIEF_TYPE");
    expect(unclearTurn.decision.suggestedQuestion).toContain("Давайте упростим");
    expect(unclearTurn.decision.suggestedQuestion).toContain("глубинное представление о себе или мире");
    expect(unclearTurn.decision.suggestedQuestion).toContain("«со мной что-то не так»");
  });

  it("switches to a more concrete belief-text prompt after an abstract answer", () => {
    const harness = createBeliefWorkHarness();

    harness.send(
      "Если это правда, то мне всегда будет трудно говорить о деньгах.\nЭто означает, что со мной что-то не так.\nСамое плохое в этом - что меня будут недооценивать.\nЭто говорит обо мне, что я недостаточно ценный специалист.",
    );

    const unclearTurn = harness.send("что-то про ценность, но пока не могу сформулировать точнее");

    expect(unclearTurn.previousStage).toBe("BELIEF_TEXT");
    expect(unclearTurn.sessionContext.meta.stage).toBe("BELIEF_TEXT");
    expect(getSelectedBelief(unclearTurn.sessionContext)).toBeUndefined();
    expect(getBeliefTextAttemptCount(unclearTurn.sessionContext)).toBe(1);
    expect(unclearTurn.decision.suggestedQuestion).toContain("Давайте сделаем это конкретнее");
    expect(unclearTurn.decision.suggestedQuestion).toContain("«со мной что-то не так»");
    expect(unclearTurn.decision.suggestedQuestion).toContain("«моя ценность зависит от того, как я справляюсь»");
  });

  it("switches to a more structured downward-arrow prompt after a single vague answer", () => {
    const harness = createBeliefWorkHarness();

    const unclearTurn = harness.send("это значит, что все плохо и со мной что-то не так");

    expect(unclearTurn.previousStage).toBe("DOWNWARD_ARROW");
    expect(unclearTurn.sessionContext.meta.stage).toBe("DOWNWARD_ARROW");
    expect(getSelectedDownwardArrow(unclearTurn.sessionContext)).toBeUndefined();
    expect(getDownwardArrowAttemptCount(unclearTurn.sessionContext)).toBe(1);
    expect(unclearTurn.decision.suggestedQuestion).toContain("Давайте разложим это по шагам");
    expect(unclearTurn.decision.suggestedQuestion).toContain("Если это правда, то...");
    expect(unclearTurn.decision.suggestedQuestion).toContain("Это говорит обо мне...");
  });

  it("switches to a numeric confidence prompt when belief confidence before is answered verbally", () => {
    const harness = createBeliefWorkHarness();

    harness.send(
      "Если это правда, то мне всегда будет трудно говорить о деньгах.\nЭто означает, что со мной что-то не так.\nСамое плохое в этом - что меня будут недооценивать.\nЭто говорит обо мне, что я недостаточно ценный специалист.",
    );
    harness.send("Моя ценность как специалиста зависит от того, насколько хорошо я умею себя продавать.");
    harness.send("глубинное убеждение");

    const unclearTurn = harness.send("довольно сильно");

    expect(unclearTurn.previousStage).toBe("BELIEF_CONFIDENCE_BEFORE");
    expect(unclearTurn.sessionContext.meta.stage).toBe("BELIEF_CONFIDENCE_BEFORE");
    expect(getBeliefConfidenceBeforeAttemptCount(unclearTurn.sessionContext)).toBe(1);
    expect(unclearTurn.decision.suggestedQuestion).toContain("Можно ответить просто числом от 0 до 100");
    expect(unclearTurn.decision.suggestedQuestion).toContain("70 - «довольно сильно»");
  });

  it("switches to a numeric confidence prompt when belief confidence after is answered verbally", () => {
    const harness = createBeliefWorkHarness();

    harness.run([
      "Если это правда, то мне всегда будет трудно говорить о деньгах.\nЭто означает, что со мной что-то не так.\nСамое плохое в этом - что меня будут недооценивать.\nЭто говорит обо мне, что я недостаточно ценный специалист.",
      "Моя ценность как специалиста зависит от того, насколько хорошо я умею себя продавать.",
      "глубинное убеждение",
      "85",
      "в компаниях часто замечают тех, кто умеет себя продвигать; мне правда сложно говорить о деньгах",
      "мои навыки не исчезают, даже если мне неловко говорить о деньгах; коллеги ценят мою работу",
      "умение говорить о деньгах - это навык, а не мера моей ценности",
      "это заставляет меня стараться и быть внимательнее",
      "я чаще тревожусь и обесцениваю себя",
      "Моя ценность как специалиста не сводится к умению себя продавать, и этот навык можно развивать.",
      "60",
    ]);

    const unclearTurn = harness.send("уже меньше, но все еще заметно");

    expect(unclearTurn.previousStage).toBe("BELIEF_CONFIDENCE_AFTER");
    expect(unclearTurn.sessionContext.meta.stage).toBe("BELIEF_CONFIDENCE_AFTER");
    expect(getBeliefConfidenceAfterAttemptCount(unclearTurn.sessionContext)).toBe(1);
    expect(unclearTurn.decision.suggestedQuestion).toContain("Здесь тоже можно ответить просто одним числом от 0 до 100");
    expect(unclearTurn.decision.suggestedQuestion).toContain("20 - «теперь оно заметно слабее»");
  });

  it("switches to a concrete evidence-for prompt after a vague answer", () => {
    const harness = createBeliefWorkHarness();

    harness.run([
      "Если это правда, то мне всегда будет трудно говорить о деньгах.\nЭто означает, что со мной что-то не так.\nСамое плохое в этом - что меня будут недооценивать.\nЭто говорит обо мне, что я недостаточно ценный специалист.",
      "Моя ценность как специалиста зависит от того, насколько хорошо я умею себя продавать.",
      "глубинное убеждение",
      "85",
    ]);

    const unclearTurn = harness.send("ну были разные случаи");

    expect(unclearTurn.previousStage).toBe("BELIEF_EVIDENCE_FOR");
    expect(unclearTurn.sessionContext.meta.stage).toBe("BELIEF_EVIDENCE_FOR");
    expect(getBeliefEvidenceForAttemptCount(unclearTurn.sessionContext)).toBe(1);
    expect(unclearTurn.decision.suggestedQuestion).toContain("1-3 конкретных факта или наблюдения");
    expect(unclearTurn.decision.suggestedQuestion).toContain("«я снова избегал говорить о деньгах»");
  });

  it("switches to a concrete evidence-against prompt after a vague answer", () => {
    const harness = createBeliefWorkHarness();

    harness.run([
      "Если это правда, то мне всегда будет трудно говорить о деньгах.\nЭто означает, что со мной что-то не так.\nСамое плохое в этом - что меня будут недооценивать.\nЭто говорит обо мне, что я недостаточно ценный специалист.",
      "Моя ценность как специалиста зависит от того, насколько хорошо я умею себя продавать.",
      "глубинное убеждение",
      "85",
      "в компаниях часто замечают тех, кто умеет себя продвигать; мне правда сложно говорить о деньгах",
    ]);

    const unclearTurn = harness.send("всякое бывало");

    expect(unclearTurn.previousStage).toBe("BELIEF_EVIDENCE_AGAINST");
    expect(unclearTurn.sessionContext.meta.stage).toBe("BELIEF_EVIDENCE_AGAINST");
    expect(getBeliefEvidenceAgainstAttemptCount(unclearTurn.sessionContext)).toBe(1);
    expect(unclearTurn.decision.suggestedQuestion).toContain("1-3 конкретных факта");
    expect(unclearTurn.decision.suggestedQuestion).toContain("«коллеги ценят мою работу»");
  });

  it("switches to a more concrete alternatives prompt after an abstract answer", () => {
    const harness = createBeliefWorkHarness();

    harness.run([
      "Если это правда, то мне всегда будет трудно говорить о деньгах.\nЭто означает, что со мной что-то не так.\nСамое плохое в этом - что меня будут недооценивать.\nЭто говорит обо мне, что я недостаточно ценный специалист.",
      "Моя ценность как специалиста зависит от того, насколько хорошо я умею себя продавать.",
      "глубинное убеждение",
      "85",
      "в компаниях часто замечают тех, кто умеет себя продвигать; мне правда сложно говорить о деньгах",
      "мои навыки не исчезают, даже если мне неловко говорить о деньгах; коллеги ценят мою работу",
    ]);

    const unclearTurn = harness.send("ну можно по-разному");

    expect(unclearTurn.previousStage).toBe("BELIEF_ALTERNATIVES");
    expect(unclearTurn.sessionContext.meta.stage).toBe("BELIEF_ALTERNATIVES");
    expect(getBeliefAlternativesAttemptCount(unclearTurn.sessionContext)).toBe(1);
    expect(unclearTurn.decision.suggestedQuestion).toContain("1-3 более гибких альтернативных объяснения");
    expect(unclearTurn.decision.suggestedQuestion).toContain("«эта реакция говорит о чувствительной теме");
  });

  it("switches to a more concrete advantages prompt after a vague answer", () => {
    const harness = createBeliefWorkHarness();

    harness.run([
      "Если это правда, то мне всегда будет трудно говорить о деньгах.\nЭто означает, что со мной что-то не так.\nСамое плохое в этом - что меня будут недооценивать.\nЭто говорит обо мне, что я недостаточно ценный специалист.",
      "Моя ценность как специалиста зависит от того, насколько хорошо я умею себя продавать.",
      "глубинное убеждение",
      "85",
      "в компаниях часто замечают тех, кто умеет себя продвигать",
      "коллеги ценят мою работу; раньше я уже справлялся с похожими задачами",
      "это чувствительная тема, которая не описывает мою ценность целиком",
    ]);

    const unclearTurn = harness.send("ну помогает как-то");

    expect(unclearTurn.previousStage).toBe("BELIEF_ADVANTAGES");
    expect(unclearTurn.sessionContext.meta.stage).toBe("BELIEF_ADVANTAGES");
    expect(getBeliefAdvantagesAttemptCount(unclearTurn.sessionContext)).toBe(1);
    expect(unclearTurn.decision.suggestedQuestion).toContain("1-3 конкретных способа");
    expect(unclearTurn.decision.suggestedQuestion).toContain("это держит меня в тонусе");
  });

  it("switches to a more concrete disadvantages prompt after a vague answer", () => {
    const harness = createBeliefWorkHarness();

    harness.run([
      "Если это правда, то мне всегда будет трудно говорить о деньгах.\nЭто означает, что со мной что-то не так.\nСамое плохое в этом - что меня будут недооценивать.\nЭто говорит обо мне, что я недостаточно ценный специалист.",
      "Моя ценность как специалиста зависит от того, насколько хорошо я умею себя продавать.",
      "глубинное убеждение",
      "85",
      "в компаниях часто замечают тех, кто умеет себя продвигать",
      "коллеги ценят мою работу; раньше я уже справлялся с похожими задачами",
      "это чувствительная тема, которая не описывает мою ценность целиком",
      "это заставляет меня готовиться тщательнее",
    ]);

    const unclearTurn = harness.send("ну мешает наверное");

    expect(unclearTurn.previousStage).toBe("BELIEF_DISADVANTAGES");
    expect(unclearTurn.sessionContext.meta.stage).toBe("BELIEF_DISADVANTAGES");
    expect(getBeliefDisadvantagesAttemptCount(unclearTurn.sessionContext)).toBe(1);
    expect(unclearTurn.decision.suggestedQuestion).toContain("1-3 конкретные цены или потери");
    expect(unclearTurn.decision.suggestedQuestion).toContain("я чаще тревожусь");
  });

  it("recognizes varied russian and english belief type phrasings", () => {
    const corePhrases = [
      "это скорее базовое глубинное убеждение",
      "похоже на root belief",
      "this feels like a core belief",
      "it seems more fundamental and deep-rooted",
    ];
    const intermediatePhrases = [
      "это скорее правило про то, как надо себя вести",
      "больше похоже на промежуточную установку",
      "this is more like an intermediate assumption",
      "it sounds surface-level, more of an if-then rule",
    ];

    for (const phrase of corePhrases) {
      const harness = createBeliefWorkHarness();
      harness.send(
        "Если это правда, то мне всегда будет трудно говорить о деньгах.\nЭто означает, что со мной что-то не так.\nСамое плохое в этом - что меня будут недооценивать.\nЭто говорит обо мне, что я недостаточно ценный специалист.",
      );
      harness.send("Моя ценность как специалиста зависит от того, насколько хорошо я умею себя продавать.");

      const result = harness.send(phrase);
      expect(result.sessionContext.meta.stage).toBe("BELIEF_CONFIDENCE_BEFORE");
      expect(getSelectedBelief(result.sessionContext)?.type).toBe("core");
      expect(isSelectedBeliefTypeConfirmed(result.sessionContext)).toBe(true);
    }

    for (const phrase of intermediatePhrases) {
      const harness = createBeliefWorkHarness();
      harness.send(
        "Если это правда, то мне всегда будет трудно говорить о деньгах.\nЭто означает, что со мной что-то не так.\nСамое плохое в этом - что меня будут недооценивать.\nЭто говорит обо мне, что я недостаточно ценный специалист.",
      );
      harness.send("Моя ценность как специалиста зависит от того, насколько хорошо я умею себя продавать.");

      const result = harness.send(phrase);
      expect(result.sessionContext.meta.stage).toBe("BELIEF_CONFIDENCE_BEFORE");
      expect(getSelectedBelief(result.sessionContext)?.type).toBe("intermediate");
      expect(isSelectedBeliefTypeConfirmed(result.sessionContext)).toBe(true);
    }
  });

  it("does not accept an action plan as an adaptive belief", () => {
    const harness = createBeliefWorkHarness();

    harness.run([
      "Если это правда, то мне всегда будет трудно говорить о деньгах.\nЭто означает, что со мной что-то не так.\nСамое плохое в этом - что меня будут недооценивать.\nЭто говорит обо мне, что я недостаточно ценный специалист.",
      "Моя ценность как специалиста зависит от того, насколько хорошо я умею себя продавать.",
      "глубинное убеждение",
      "85",
      "в компаниях часто замечают тех, кто умеет себя продвигать; мне правда сложно говорить о деньгах",
      "мои навыки не исчезают, даже если мне неловко говорить о деньгах; коллеги ценят мою работу",
      "умение говорить о деньгах - это навык, а не мера моей ценности",
      "это заставляет меня стараться и быть внимательнее",
      "я чаще тревожусь и обесцениваю себя",
    ]);

    const turn = harness.send("мне нужно чаще напоминать себе об этом и тренировать самопрезентацию");

    expect(turn.previousStage).toBe("ADAPTIVE_BELIEF");
    expect(turn.sessionContext.meta.stage).toBe("ADAPTIVE_BELIEF");
    expect(getSelectedAdaptiveBelief(turn.sessionContext)?.text).toBe("");
  });

  it("keeps the rational part of a hybrid adaptive-belief answer and drops the action-plan tail", () => {
    const harness = createBeliefWorkHarness();

    harness.run([
      "Если это правда, то мне всегда будет трудно говорить о деньгах.\nЭто означает, что со мной что-то не так.\nСамое плохое в этом - что меня будут недооценивать.\nЭто говорит обо мне, что я недостаточно ценный специалист.",
      "Моя ценность как специалиста зависит от того, насколько хорошо я умею себя продавать.",
      "глубинное убеждение",
      "85",
      "в компаниях часто замечают тех, кто умеет себя продвигать; мне правда сложно говорить о деньгах",
      "мои навыки не исчезают, даже если мне неловко говорить о деньгах; коллеги ценят мою работу",
      "умение говорить о деньгах - это навык, а не мера моей ценности",
      "это заставляет меня стараться и быть внимательнее",
      "я чаще тревожусь и обесцениваю себя",
    ]);

    const turn = harness.send("моя ценность не сводится к умению себя продавать, а дальше мне нужно спокойнее тренировать этот навык");

    expect(turn.previousStage).toBe("ADAPTIVE_BELIEF");
    expect(turn.sessionContext.meta.stage).toBe("ADAPTIVE_BELIEF_CONFIDENCE");
    expect(getSelectedAdaptiveBelief(turn.sessionContext)?.text).toBe(
      "моя ценность не сводится к умению себя продавать",
    );
  });

  it("does not accept a long rational reflection as belief homework", () => {
    const harness = createBeliefWorkHarness();

    harness.run([
      "Если это правда, то мне всегда будет трудно говорить о деньгах.\nЭто означает, что со мной что-то не так.\nСамое плохое в этом - что меня будут недооценивать.\nЭто говорит обо мне, что я недостаточно ценный специалист.",
      "Моя ценность как специалиста зависит от того, насколько хорошо я умею себя продавать.",
      "глубинное убеждение",
      "85",
      "в компаниях часто замечают тех, кто умеет себя продвигать; мне правда сложно говорить о деньгах",
      "мои навыки не исчезают, даже если мне неловко говорить о деньгах; коллеги ценят мою работу",
      "умение говорить о деньгах - это навык, а не мера моей ценности",
      "это заставляет меня стараться и быть внимательнее",
      "я чаще тревожусь и обесцениваю себя",
      "Моя ценность как специалиста не сводится к умению себя продавать.",
      "60",
      "40",
    ]);

    const turn = harness.send("моя ценность не сводится к одному навыку, и важно помнить об этом в разных ситуациях");

    expect(turn.previousStage).toBe("BELIEF_HOMEWORK");
    expect(turn.sessionContext.meta.stage).toBe("BELIEF_HOMEWORK");
    expect(getSelectedBeliefHomework(turn.sessionContext)).toBeUndefined();
  });

  it("keeps the concrete homework part of a hybrid homework answer", () => {
    const harness = createBeliefWorkHarness();

    harness.run([
      "Если это правда, то мне всегда будет трудно говорить о деньгах.\nЭто означает, что со мной что-то не так.\nСамое плохое в этом - что меня будут недооценивать.\nЭто говорит обо мне, что я недостаточно ценный специалист.",
      "Моя ценность как специалиста зависит от того, насколько хорошо я умею себя продавать.",
      "глубинное убеждение",
      "85",
      "в компаниях часто замечают тех, кто умеет себя продвигать; мне правда сложно говорить о деньгах",
      "мои навыки не исчезают, даже если мне неловко говорить о деньгах; коллеги ценят мою работу",
      "умение говорить о деньгах - это навык, а не мера моей ценности",
      "это заставляет меня стараться и быть внимательнее",
      "я чаще тревожусь и обесцениваю себя",
      "Моя ценность как специалиста не сводится к умению себя продавать.",
      "60",
      "40",
    ]);

    const turn = harness.send("моя ценность не сводится к одному навыку, а дальше я хочу замечать ситуации, где мою работу ценят без самопрезентации");

    expect(turn.previousStage).toBe("BELIEF_HOMEWORK");
    expect(turn.sessionContext.meta.stage).toBe("END");
    expect(getSelectedBeliefHomework(turn.sessionContext)?.action).toBe(
      "замечать ситуации, где мою работу ценят без самопрезентации",
    );
  });

  it("shows a summary note when adaptive belief or homework was auto-trimmed from a longer answer", () => {
    const harness = createBeliefWorkHarness();

    const finalContext = harness.run([
      "Если это правда, то мне всегда будет трудно говорить о деньгах.\nЭто означает, что со мной что-то не так.\nСамое плохое в этом - что меня будут недооценивать.\nЭто говорит обо мне, что я недостаточно ценный специалист.",
      "Моя ценность как специалиста зависит от того, насколько хорошо я умею себя продавать.",
      "глубинное убеждение",
      "85",
      "в компаниях часто замечают тех, кто умеет себя продвигать; мне правда сложно говорить о деньгах",
      "мои навыки не исчезают, даже если мне неловко говорить о деньгах; коллеги ценят мою работу",
      "умение говорить о деньгах - это навык, а не мера моей ценности",
      "это заставляет меня стараться и быть внимательнее",
      "я чаще тревожусь и обесцениваю себя",
      "моя ценность не сводится к умению себя продавать, а дальше мне нужно спокойнее тренировать этот навык",
      "60",
      "40",
      "моя ценность не сводится к одному навыку, а дальше я хочу замечать ситуации, где мою работу ценят без самопрезентации",
    ]).sessionContext;

    const summary = buildBeliefWorkSummary(finalContext, "ru");

    expect(summary).toContain("пометка: автоматически выделено из более длинного ответа");
    expect(summary).toContain("пометка к домашнему заданию: автоматически выделено из более длинного ответа");
  });
});
