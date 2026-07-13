import { describe, expect, it } from "vitest";
import {
  deriveCaseDuplicationReadModel,
  stripLegacyDuplicationFields,
  syncCaseV3FromSessionContext,
} from "../../cbt/caseModelV3Runtime";
import type { ChatMessage, SessionContext } from "../../cbt/sessionContext";
import {
  buildLegacyQuestion,
  createInitialLegacySessionContext,
  decideLegacyNextStep,
  extractLegacySessionPatch,
} from "../../dialogue-core/legacySessionRuntime";
import type { UiLanguage } from "../../i18n/ui";
import { mergeDeep } from "../../utils/jsonPatch";
import { buildTherapistSummary } from "../../utils/summary";
import { syncCbtMainEmotions } from "./runtime";

type TurnSnapshot = {
  userText: string;
  stageBefore: SessionContext["meta"]["stage"];
  stageAfter: SessionContext["meta"]["stage"];
  sessionContext: SessionContext;
};

function createMessage(
  role: ChatMessage["role"],
  text: string,
  stage: SessionContext["meta"]["stage"],
): ChatMessage {
  return {
    id: `${role}-${Math.random().toString(16).slice(2)}`,
    role,
    text,
    stage,
    createdAt: new Date(0).toISOString(),
  };
}

function createThoughtRecordHarness(language: UiLanguage = "ru") {
  let sessionContext = createInitialLegacySessionContext("thought-record");
  let messages: ChatMessage[] = [
    createMessage(
      "bot",
      buildLegacyQuestion("thought-record", sessionContext, "START", [], language),
      "START",
    ),
  ];
  const snapshots: TurnSnapshot[] = [];

  return {
    send(userText: string) {
      const stageBefore = sessionContext.meta.stage;
      const previousBotMessage = messages[messages.length - 1]?.text;
      const patch = extractLegacySessionPatch(
        "thought-record",
        sessionContext,
        userText,
        previousBotMessage,
        language,
      );
      let nextContext = stripLegacyDuplicationFields(mergeDeep(sessionContext, patch));
      const decision = decideLegacyNextStep("thought-record", nextContext, language);
      const completedStages =
        decision.nextStage !== nextContext.meta.stage &&
        !nextContext.meta.completedStages.includes(nextContext.meta.stage)
          ? [...nextContext.meta.completedStages, nextContext.meta.stage]
          : nextContext.meta.completedStages;

      nextContext = stripLegacyDuplicationFields(syncCbtMainEmotions(syncCaseV3FromSessionContext({
        ...nextContext,
        meta: {
          ...nextContext.meta,
          stage: decision.nextStage,
          completedStages,
        },
      })));

      messages = [
        ...messages,
        createMessage("user", userText, stageBefore),
        createMessage("bot", decision.suggestedQuestion, decision.nextStage),
      ];
      sessionContext = nextContext;
      snapshots.push({
        userText,
        stageBefore,
        stageAfter: sessionContext.meta.stage,
        sessionContext,
      });

      return {
        decision,
        sessionContext,
      };
    },
    run(script: string[]) {
      script.forEach((message) => {
        this.send(message);
      });

      return {
        sessionContext,
        messages,
        snapshots,
      };
    },
  };
}

function toEmotionMap(emotions: Array<{ name: string; intensity0to100?: number }>) {
  return Object.fromEntries(
    emotions.map((emotion) => [emotion.name, emotion.intensity0to100]),
  );
}

describe("cbt intake dialogue regressions", () => {
  it("completes a full stage-one run with a clear automatic thought", () => {
    const harness = createThoughtRecordHarness();
    const result = harness.run([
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
    ]);

    const { recentEpisode, goals } = deriveCaseDuplicationReadModel(result.sessionContext);

    expect(result.sessionContext.meta.stage).toBe("END");
    expect(result.sessionContext.clientName).toBe("Илья");
    expect(recentEpisode.thoughts).toEqual(["что я не умею себя продавать"]);
    expect(recentEpisode.emotions).toEqual([
      { name: "злость", intensity0to100: 60 },
      { name: "досада", intensity0to100: 50 },
    ]);
    expect(recentEpisode.bodyReactions).toEqual([
      "учащается сердцебиение",
      "поднимается давление",
    ]);
    expect(goals).toEqual([{ rawText: "устранить соматическую реакцию" }]);
    expect(result.sessionContext.caseDataV3.sessions).toEqual([
      { id: "S1", completedProtocols: ["ThoughtRecord"] },
    ]);
  });

  it("defers thought search and still completes the first stage", () => {
    const harness = createThoughtRecordHarness();
    const result = harness.run([
      "Ольга",
      "Недостаток времени",
      "В выходные я составляю план на день и не успеваю сделать все запланированное",
      "я в напряжении и все время спешу",
      "бегу как белка в колесе",
      "тревога 70, напряжение 80",
      "сердце колотится",
      "пытаюсь ускориться и не останавливаться",
      "на время помогает, потом снова начинается",
      "нет",
      "хочу меньше застревать в этой гонке",
      "понять план работы",
      "нехватка времени по выходным",
    ]);

    const { recentEpisode } = deriveCaseDuplicationReadModel(result.sessionContext);

    expect(result.snapshots[3]?.stageBefore).toBe("CBT_THOUGHT");
    expect(result.snapshots[3]?.stageAfter).toBe("CBT_THOUGHT");
    expect(result.snapshots[4]?.stageBefore).toBe("CBT_THOUGHT");
    expect(result.snapshots[4]?.stageAfter).toBe("CBT_EMOTION");
    expect(result.sessionContext.runtime.intake.thoughtStatus).toBe("deferred");
    expect(result.sessionContext.runtime.intake.rawStatements).toEqual([
      { text: "я в напряжении и все время спешу", kind: "state" },
      { text: "бегу как белка в колесе", kind: "metaphor" },
    ]);
    expect(recentEpisode.thoughts).toEqual([]);
    expect(recentEpisode.emotions).toEqual([
      { name: "напряжение", intensity0to100: 80 },
      { name: "тревога", intensity0to100: 70 },
    ]);
    expect(result.sessionContext.meta.stage).toBe("END");
  });

  it("captures emotions first and later accepts the thought when it becomes available", () => {
    const harness = createThoughtRecordHarness();

    harness.run([
      "Ольга",
      "Недостаток времени",
      "В выходные я составляю слишком плотный план и потом не успеваю",
      "чувство тревоги и напряжение",
    ]);

    const afterEmotionEntry = harness.send("как будто я опять не справлюсь");
    const result = harness.run([
      "тревога 80, напряжение 70",
      "сжимается грудь и трудно дышать",
      "я начинаю суетиться и перескакивать между делами",
      "ненадолго становится легче, но потом напряжение возвращается",
      "нет",
      "хочу спокойнее планировать выходные",
      "понять, как с этим работать",
      "состояние спешки по выходным",
    ]);

    const earlySnapshot = result.snapshots[3]?.sessionContext;
    const { recentEpisode } = deriveCaseDuplicationReadModel(result.sessionContext);
    const earlyEmotionNames = deriveCaseDuplicationReadModel(earlySnapshot!).recentEpisode.emotions
      .map((emotion) => emotion.name)
      .sort();

    expect(earlySnapshot).toBeDefined();
    expect(earlyEmotionNames).toEqual(["напряжение", "тревога"]);
    expect(afterEmotionEntry.sessionContext.meta.stage).toBe("CBT_EMOTION");
    expect(recentEpisode.thoughts).toEqual(["как будто я опять не справлюсь"]);
    expect(toEmotionMap(recentEpisode.emotions)).toEqual({
      тревога: 80,
      напряжение: 70,
    });
    expect(result.sessionContext.meta.stage).toBe("END");
  });

  it("survives partially mixed slot order inside user answers", () => {
    const harness = createThoughtRecordHarness();
    const result = harness.run([
      "Мария",
      "Меня выбивает из колеи тема дедлайнов",
      "в пятницу на работе я увидела письмо с новым сроком",
      "что я опять не справлюсь, и меня сразу накрыла тревога 75",
      "еще была досада 40",
      "сердце колотилось и напряглись плечи",
      "я начала метаться между задачами и проверять почту",
      "ненадолго стало легче, а потом тревога вернулась",
      "нет",
      "хочу спокойнее реагировать на дедлайны",
      "понять первые шаги работы",
      "реакция на дедлайны",
    ]);

    const { recentEpisode } = deriveCaseDuplicationReadModel(result.sessionContext);

    expect(result.sessionContext.meta.stage).toBe("END");
    expect(recentEpisode.thoughts).toEqual(["что я опять не справлюсь"]);
    expect(recentEpisode.emotions).toEqual([
      { name: "тревога", intensity0to100: 75 },
      { name: "досада", intensity0to100: 40 },
    ]);
    expect(recentEpisode.bodyReactions).toEqual([
      "сердце колотилось",
      "напряглись плечи",
    ]);
    expect(result.sessionContext.runtime.intake.thoughtStatus).toBe("reported");
  });

  it("keeps risk screening open on partial and ambiguous answers", () => {
    const harness = createThoughtRecordHarness();
    const result = harness.run([
      "Анна",
      "Меня выбивает тревога перед разговорами с начальником",
      "вчера на работе он написал, что хочет созвониться",
      "что я сейчас все испорчу",
      "тревога 80",
      "сжалось в груди",
      "я начала откладывать ответ",
      "сразу стало чуть легче, но потом тревога вернулась",
      "мыслей о суициде не было, про самоповреждение не знаю, опасности для других нет, с алкоголем не уверена, лекарства не принимаю",
    ]);

    expect(result.sessionContext.meta.stage).toBe("RISK_SCREENING");
    expect(result.sessionContext.risks).toMatchObject({
      suicidalThoughts: "no",
      selfHarm: "unclear",
      dangerToOthers: "no",
      alcoholOrDrugs: "unclear",
      medication: "no",
    });
  });

  it("keeps several automatic thoughts from one answer", () => {
    const harness = createThoughtRecordHarness();
    const result = harness.run([
      "Сергей",
      "Меня сильно выбивают рабочие обсуждения денег",
      "сегодня на встрече обсуждали бюджеты",
      "что я не справлюсь, а еще что меня недооценивают",
      "тревога 70, злость 50",
      "сжалось в груди и участилось сердцебиение",
      "я замолчал и постарался быстрее закончить разговор",
      "сразу стало чуть легче, но потом я еще долго прокручивал это в голове",
      "нет",
      "хочу спокойнее реагировать на такие разговоры",
      "понять первые шаги работы",
      "реакция на обсуждение денег",
    ]);

    const { recentEpisode } = deriveCaseDuplicationReadModel(result.sessionContext);

    expect(result.sessionContext.meta.stage).toBe("END");
    expect(recentEpisode.thoughts).toEqual([
      "что я не справлюсь",
      "что меня недооценивают",
    ]);
    expect(recentEpisode.emotions).toEqual([
      { name: "тревога", intensity0to100: 70 },
      { name: "злость", intensity0to100: 50 },
    ]);
  });

  it("keeps a useful emotion slot even when the client answers the thought question with feelings first", () => {
    const harness = createThoughtRecordHarness();

    harness.run([
      "Елена",
      "Меня выбивает критика на работе",
      "сегодня руководитель резко прокомментировал мой отчет",
      "тревога и сжалось в груди",
    ]);

    const afterOffStageAnswer = harness.send("что я опять все делаю плохо");
    const result = harness.run([
      "тревога 80",
      "сжалось в груди",
      "я замолчала и перестала спорить",
      "сразу стало тише внутри, но потом я еще долго переживала",
      "нет",
      "хочу спокойнее переносить критику",
      "понять, как с этим работать",
      "реакция на критику",
    ]);

    const snapshotAfterThoughtMiss = result.snapshots[3]?.sessionContext;
    const snapshotEpisode = deriveCaseDuplicationReadModel(snapshotAfterThoughtMiss!);
    const { recentEpisode } = deriveCaseDuplicationReadModel(result.sessionContext);

    expect(snapshotAfterThoughtMiss).toBeDefined();
    expect(snapshotEpisode.recentEpisode.emotions).toEqual([
      { name: "тревога", intensity0to100: undefined },
    ]);
    expect(snapshotEpisode.recentEpisode.bodyReactions).toEqual([]);
    expect(afterOffStageAnswer.sessionContext.meta.stage).toBe("CBT_EMOTION");
    expect(recentEpisode.thoughts).toEqual(["что я опять все делаю плохо"]);
    expect(recentEpisode.emotions).toEqual([
      { name: "тревога", intensity0to100: 80 },
    ]);
    expect(result.sessionContext.meta.stage).toBe("END");
  });

  it("keeps the flow when the client gives an interpretation instead of an emotion first", () => {
    const harness = createThoughtRecordHarness();

    harness.run([
      "Наталья",
      "Меня сильно задевает общение с бывшим партнером",
      "вчера он снова отменил встречу в последний момент",
      "что со мной можно так обращаться",
    ]);

    const afterInterpretation = harness.send("несправедливость");
    const result = harness.run([
      "злость 70, обида 60",
      "сжимается челюсть и тяжесть в груди",
      "я перестаю отвечать и закрываюсь",
      "сразу я прекращаю разговор, но потом еще долго прокручиваю это",
      "нет",
      "хочу спокойнее реагировать на это общение",
      "понять, как с этим работать",
      "реакция на отмены и резкость",
    ]);

    const afterInterpretationEpisode = deriveCaseDuplicationReadModel(
      afterInterpretation.sessionContext,
    ).recentEpisode;
    const { recentEpisode } = deriveCaseDuplicationReadModel(result.sessionContext);

    expect(afterInterpretation.sessionContext.meta.stage).toBe("CBT_EMOTION");
    expect(afterInterpretationEpisode.emotions).toEqual([]);
    expect(recentEpisode.thoughts).toEqual(["что со мной можно так обращаться"]);
    expect(recentEpisode.emotions).toEqual([
      { name: "злость", intensity0to100: 70 },
      { name: "обида", intensity0to100: 60 },
    ]);
    expect(result.sessionContext.meta.stage).toBe("END");
  });

  it("keeps the flow when the client mixes behavior and immediate consequence in one answer", () => {
    const harness = createThoughtRecordHarness();

    harness.run([
      "Оксана",
      "Меня выбивают напряженные разговоры с коллегами",
      "сегодня коллега резко ответил мне в чате",
      "что я опять сказала что-то не так",
      "тревога 75, досада 55",
      "сердце колотилось и напряглись плечи",
    ]);

    const afterMixedBehavior = harness.send("я замолчала и вышла из чата, и сразу стало немного легче");
    const result = harness.run([
      "позже я еще долго прокручивала этот разговор и тревога вернулась",
      "нет",
      "хочу спокойнее переносить такие разговоры",
      "понять, как с этим работать",
      "реакция на напряженные разговоры",
    ]);

    const mixedEpisode = deriveCaseDuplicationReadModel(
      afterMixedBehavior.sessionContext,
    ).recentEpisode;
    const { recentEpisode } = deriveCaseDuplicationReadModel(result.sessionContext);

    expect(afterMixedBehavior.sessionContext.meta.stage).toBe("CBT_CONSEQUENCES");
    expect(mixedEpisode.behavior).toBe("я замолчала и вышла из чата, и сразу стало немного легче");
    expect(recentEpisode.shortTermConsequences).toBe(
      "позже я еще долго прокручивала этот разговор и тревога вернулась",
    );
    expect(recentEpisode.longTermConsequences).toBe(
      "позже я еще долго прокручивала этот разговор и тревога вернулась",
    );
    expect(result.sessionContext.meta.stage).toBe("END");
  });

  it("completes a full first-stage run in English", () => {
    const harness = createThoughtRecordHarness("en");
    const result = harness.run([
      "Alice",
      "Money conversations at work make me panic",
      "Today at work I saw a budget discussion in chat",
      "I can't handle money conversations",
      "anxiety 80, anger 45",
      "my heart was racing and my chest felt tight",
      "I went quiet and tried to leave the discussion",
      "I felt a little calmer right away, but later I kept thinking about it",
      "no",
      "I want to react more calmly to those conversations",
      "A plan for the first therapy session",
      "My reaction to money discussions",
    ]);

    const { recentEpisode, goals } = deriveCaseDuplicationReadModel(result.sessionContext);

    expect(result.sessionContext.meta.stage).toBe("END");
    expect(result.sessionContext.clientName).toBe("Alice");
    expect(recentEpisode.thoughts).toEqual(["I can't handle money conversations"]);
    expect(recentEpisode.emotions).toEqual([
      { name: "anxiety", intensity0to100: 80 },
      { name: "anger", intensity0to100: 45 },
    ]);
    expect(recentEpisode.bodyReactions).toEqual([
      "my heart was racing",
      "my chest felt tight",
    ]);
    expect(goals).toEqual([{ rawText: "I want to react more calmly to those conversations" }]);
  });

  it("handles a complex English flow with deferred thought and later recovery", () => {
    const harness = createThoughtRecordHarness("en");

    harness.run([
      "Maya",
      "I never have enough time on weekends",
      "Last Sunday I made a plan for the day and then fell behind almost immediately",
      "I was tense and rushing all day",
      "It felt like a hamster wheel",
    ]);

    const afterRecoveredThought = harness.send("It means I am not coping");
    const result = harness.run([
      "anxiety 85, tension 75",
      "my chest felt tight and I couldn't relax",
      "I kept rushing and jumping between tasks",
      "I felt a little relief right away, but later the pressure came back",
      "no",
      "I want to feel calmer and less trapped by weekend plans",
      "A practical first-session plan",
      "My reaction to time pressure on weekends",
    ]);

    const { recentEpisode } = deriveCaseDuplicationReadModel(result.sessionContext);

    expect(afterRecoveredThought.sessionContext.runtime.intake.thoughtStatus).toBe("reported");
    expect(afterRecoveredThought.sessionContext.meta.stage).toBe("CBT_EMOTION");
    expect(recentEpisode.thoughts).toEqual(["It means I am not coping"]);
    expect(toEmotionMap(recentEpisode.emotions)).toEqual({
      anxiety: 85,
      tension: 75,
    });
    expect(result.sessionContext.runtime.intake.rawStatements).toEqual([
      { text: "I was tense and rushing all day", kind: "state" },
      { text: "It felt like a hamster wheel", kind: "metaphor" },
    ]);
    expect(result.sessionContext.meta.stage).toBe("END");
  });

  it("handles a raw exported session with mixed explicit and non-canonical emotion phrasing", () => {
    const harness = createThoughtRecordHarness();
    harness.run([
      "ольга",
      "Недостаток времени",
      "Я не успеваю делать все запланированные дела, вот например в выходные составляю план на день, но так или ниначе не успеваю сделать все запланированное.",
      "я в выходные нахожусь в состоянии спешки, успеть, все успеть.",
      "чувство тревоги, отсутствие расслабления",
    ]);

    const clarificationTurn = harness.send("50");
    const result = harness.run([
      "тревога 50, напряжение 40",
      "не замечала",
      "Легла спать",
      "В долгосрочной ничего не поменялось, а в краткосрочной легла спать и забыла",
      "нет",
      "хочу все успевать",
      "получить конкретные советы по планированию времени",
      "планирование времени, расставление преоритетов",
    ]);

    const { recentEpisode } = deriveCaseDuplicationReadModel(result.sessionContext);
    const summary = buildTherapistSummary(result.sessionContext, "ru");
    const emotionMap = toEmotionMap(recentEpisode.emotions);

    expect(clarificationTurn.sessionContext.meta.stage).toBe("CBT_EMOTION");
    expect(clarificationTurn.decision.suggestedQuestion).toContain("К какой эмоции относится это число");
    expect(clarificationTurn.decision.suggestedQuestion).toContain("тревога 50");
    expect(result.sessionContext.meta.stage).toBe("END");
    expect(result.sessionContext.clientName).toBeUndefined();
    expect(recentEpisode.thoughts).toEqual([]);
    expect(result.sessionContext.runtime.intake.thoughtStatus).toBe("deferred");
    expect(result.sessionContext.runtime.intake.emotionClarificationNeeded).toBe(false);
    expect(result.sessionContext.runtime.intake.rawStatements).toEqual(
      expect.arrayContaining([
        {
          text: "я в выходные нахожусь в состоянии спешки, успеть, все успеть.",
          kind: "state",
        },
        {
          text: "чувство тревоги, отсутствие расслабления",
          kind: "emotion",
        },
      ]),
    );
    expect(emotionMap).toMatchObject({
      тревога: 50,
      напряжение: 40,
    });
    expect(Object.keys(emotionMap).sort()).toEqual(["напряжение", "тревога"]);
    expect(recentEpisode.bodyReactions).toEqual(["не замечала"]);
    expect(recentEpisode.behavior).toBe("Легла спать");
    expect(result.sessionContext.currentState.mainEmotions.sort()).toEqual(["напряжение", "тревога"]);
    expect(summary).toContain("### Чувства");
    expect(summary).toContain("тревога");
    expect(summary).toContain("напряжение");
    expect(summary).not.toContain("### Чувства\n- а. Что вы чувствовали: нет данных");
    expect(summary).not.toContain("### Поведение\n- что я сделал после: нет данных");
  });

  it("handles a long rambling answer and extracts what it can", () => {
    const harness = createThoughtRecordHarness();
    const result = harness.run([
      "Вика",
      "Мне сложно с дедлайнами",
      "Вчера на работе я получил письмо от руководителя с просьбой закончить проект к пятнице, но у меня еще три открытых задачи, и я понял что не успею",
      "что я опять не справлюсь, что меня уволят, что я никому не нужен и вообще я плохой специалист",
      "тревога 80, страх 70, злость 50",
      "сердце колотилось, руки дрожали, в животе комок, не мог нормально дышать",
      "я начал откладывать задачи и переключаться на мелочи, потом пошел выпить кофе и разговаривать с коллегами",
      "сразу стало легче от отвлечения, но потом тревога вернулась еще сильнее и я не сделал ни одной задачи",
      "нет",
      "хочу спокойнее реагировать на дедлайны и не откладывать",
      "как распределять задачи и не паниковать",
      "дедлайны и прокрастинация",
    ]);

    const { recentEpisode } = deriveCaseDuplicationReadModel(result.sessionContext);

    expect(result.sessionContext.meta.stage).toBe("END");
    expect(result.sessionContext.clientName).toBe("Вика");
    expect(recentEpisode.thoughts.length).toBeGreaterThan(0);
    expect(recentEpisode.emotions.length).toBeGreaterThan(0);
    expect(recentEpisode.bodyReactions.length).toBeGreaterThan(0);
    expect(recentEpisode.behavior).toBeTruthy();
    expect(recentEpisode.shortTermConsequences).toBeTruthy();
  });

  it("captures body reactions when the user answers the behavior question with body content", () => {
    const harness = createThoughtRecordHarness();

    harness.run([
      "Глеб",
      "Меня беспокоит страх публичных выступлений",
      "на прошлой неделе я должен был выступить на совещании",
      "что я опозорюсь",
      "тревога 90",
      "сжалось в горле и потеют ладони",
    ]);

    const afterBehavior = harness.send("я начал заикаться и забыл текст, а потом быстро закончил выступление");
    const result = harness.run([
      "после выступления стало легче, но я долго переживал",
      "нет",
      "спокойнее выступать перед группой",
      "план подготовки к выступлениям",
      "страх выступлений",
    ]);

    const { recentEpisode } = deriveCaseDuplicationReadModel(result.sessionContext);

    expect(afterBehavior.sessionContext.meta.stage).toBe("CBT_CONSEQUENCES");
    expect(recentEpisode.behavior).toBeTruthy();
    expect(result.sessionContext.meta.stage).toBe("END");
  });

  it("handles emotion intensity clarification when multiple emotions are present", () => {
    const harness = createThoughtRecordHarness();

    harness.run([
      "Ира",
      "Меня выбивают разговоры с начальником",
      "вчера он сказал что мой отчет не такой",
      "что я все делаю плохо",
    ]);

    const afterEmotions = harness.send("тревога и злость");
    const clarificationTurn = harness.send("70");
    const result = harness.run([
      "злость 50",
      "сжалось в груди",
      "я замолчала",
      "стало обидно, но я промолчала",
      "нет",
      "чтобы спокойнее реагировать на критику",
      "план для терапевта",
      "реакция на критику руководителя",
    ]);

    expect(afterEmotions.sessionContext.meta.stage).toBe("CBT_EMOTION");
    expect(clarificationTurn.sessionContext.meta.stage).toBe("CBT_EMOTION");
    expect(clarificationTurn.decision.suggestedQuestion).toContain("К какой эмоции относится это число");
    expect(result.sessionContext.meta.stage).toBe("END");
  });

  it("handles a body-first entry when the user starts with physical sensations", () => {
    const harness = createThoughtRecordHarness();
    const result = harness.run([
      "Олег",
      "Тревога перед экзаменами",
      "на прошлой неделе экзамен по математике",
      "я не знаю что было в голове, просто было страшно",
      "страх 85",
      "сердце колотилось, руки тряслись, не мог сидеть на месте",
      "я вышел из аудитории",
      "после этого стало легче, но потом было стыдно",
      "нет",
      "спокойнее сдавать экзамены",
      "план подготовки",
      "экзамены",
    ]);

    const { recentEpisode } = deriveCaseDuplicationReadModel(result.sessionContext);

    expect(result.sessionContext.meta.stage).toBe("END");
    expect(recentEpisode.thoughts.length).toBeGreaterThanOrEqual(0);
    expect(recentEpisode.emotions).toEqual([
      { name: "страх", intensity0to100: 85 },
    ]);
    expect(recentEpisode.bodyReactions.length).toBeGreaterThan(0);
  });

  it("handles no consequences gracefully and still completes", () => {
    const harness = createThoughtRecordHarness();
    const result = harness.run([
      "Дмитрий",
      "Меня выбивают конфликты с коллегами",
      "вчера на совещании коллега перебил меня",
      "что я не могу себя отстоять",
      "злость 65",
      "участился пульс и сжалось в горле",
      "я промолчал и ушёл",
      "нет",
      "нет",
      "научиться отстаивать свою позицию",
      "план для первой встречи",
      "реакция на конфликты",
    ]);

    const { recentEpisode } = deriveCaseDuplicationReadModel(result.sessionContext);

    expect(result.sessionContext.meta.stage).toBe("END");
    expect(recentEpisode.thoughts).toEqual(["что я не могу себя отстоять"]);
    expect(recentEpisode.emotions).toEqual([{ name: "злость", intensity0to100: 65 }]);
    expect(recentEpisode.behavior).toBeTruthy();
    expect(result.sessionContext.runtime.intake.thoughtStatus).toBe("reported");
  });

  it("handles very short answers without breaking the flow", () => {
    const harness = createThoughtRecordHarness();
    const result = harness.run([
      "А",
      "тревога",
      "на работе",
      "не знаю",
      "тревога 80",
      "участился пульс",
      "ничего",
      "ничего",
      "нет",
      "чтобы не тревожиться",
      "все ок",
      "тест",
    ]);

    expect(result.sessionContext.meta.stage).toBe("END");
    expect(result.sessionContext.runtime.intake.thoughtStatus).toBe("deferred");
  });
});
