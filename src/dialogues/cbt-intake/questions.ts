import type {
  BuildBridgeParams,
  BuildQuestionParams,
  DialogueState,
} from "../../dialogue-core/types";
import { deriveCaseDuplicationReadModel } from "../../cbt/caseModelV3Runtime";
import { createInitialSessionContext, type SessionContext } from "../../cbt/sessionContext";
import type { SessionStage } from "../../cbt/stages";
import type { UiLanguage } from "../../i18n/ui";
import type { CbtIntakeContext } from "./types";

export const cbtStageQuestionsByLanguage: Record<
  UiLanguage,
  Partial<Record<SessionStage, string>>
> = {
  ru: {
    START:
      "Я помогу вам подготовить протокол мыслей по методике когнитивно-поведенческой терапии. Как мне лучше к вам обращаться?",
    CONSENT_AND_FRAME:
      "Прежде чем продолжить, хочу коротко согласовать формат: я буду задавать по одному вопросу, чтобы бережно собрать картину, а в конце помогу оформить протокол мыслей в читаемом виде. Вам такой формат подходит?",
    CURRENT_STATE:
      "Как бы вы оценили свое текущее состояние от 0 до 100, и какие эмоции сейчас наиболее заметны?",
    MAIN_COMPLAINT:
      "С чем вам хотелось бы разобраться в первую очередь? Что сейчас беспокоит вас больше всего?",
    EPISODE_SELECTION:
      "Чтобы лучше понять цепочку, давайте возьмем один недавний конкретный эпизод. Что именно произошло?",
    CBT_SITUATION:
      "Если удобно, немного уточните контекст: где это было, когда и был ли рядом кто-то еще?",
    CBT_THOUGHT: "Какие автоматические мысли появились у вас в голове в тот момент? Можно назвать одну главную мысль или несколько коротких формулировок.",
    CBT_EMOTION:
      "Что вы тогда почувствовали? Если эмоций было несколько, можно назвать их и по возможности оценить интенсивность каждой по шкале от 0 до 100.",
    CBT_BODY: "Что вы заметили тогда в теле? Какие ощущения появились?",
    CBT_BEHAVIOR:
      "Что вы сделали после этого? Как вы попытались справиться с этим состоянием?",
    CBT_CONSEQUENCES:
      "Что это дало вам сразу, а что осталось позже или повторялось потом?",
    RISK_SCREENING:
      "Мне нужно коротко и бережно уточнить один важный момент про безопасность: были ли в последнее время мысли о самоповреждении, суициде, опасности для других, а также были ли сложности с алкоголем, веществами или приемом лекарств?",
    GOALS: "Какого результата вам хотелось бы получить от работы над этой темой?",
    EXPECTATIONS: "Что было бы для вас полезно получить от первой встречи с терапевтом?",
    AGENDA: "Какие темы или вопросы особенно важно вынести на первую встречу с терапевтом?",
    SUMMARY_FOR_THERAPIST:
      "Спасибо, основную структуру я собрал. Теперь можно оформить протокол мыслей в читаемом виде.",
    END: "На этом основная вводная часть собрана.",
  },
  en: {
    START:
      "I'll help you prepare a CBT thought record step by step. What would you like me to call you?",
    CONSENT_AND_FRAME:
      "Before we continue, I'd like to quickly align on the format: I'll ask one question at a time to build a clear picture, and at the end I'll help format a readable thought record. Does that format work for you?",
    CURRENT_STATE:
      "How would you rate your current state from 0 to 100, and which emotions feel most noticeable right now?",
    MAIN_COMPLAINT:
      "What would you most like to work through first? What feels most troubling right now?",
    EPISODE_SELECTION:
      "To understand the pattern more clearly, let's choose one recent specific episode. What exactly happened?",
    CBT_SITUATION:
      "If it feels okay, could you add a little context: where was this, when did it happen, and was anyone else there?",
    CBT_THOUGHT:
      "What automatic thoughts showed up in your mind in that moment? You can name one main thought or a few short thought phrases.",
    CBT_EMOTION:
      "What did you feel then? If there was more than one emotion, you can name them and, if possible, rate each one from 0 to 100.",
    CBT_BODY:
      "What did you notice in your body at that moment? What physical sensations showed up?",
    CBT_BEHAVIOR:
      "What did you do after that? How did you try to cope with what you were feeling?",
    CBT_CONSEQUENCES:
      "What did that give you right away, and what seemed to stay with you later?",
    RISK_SCREENING:
      "I need to briefly and carefully ask one important safety question: have there recently been thoughts of self-harm, suicide, danger to others, or any difficulties related to alcohol, substances, or medication use?",
    GOALS: "What outcome would you most like to get from working on this topic?",
    EXPECTATIONS:
      "What would feel most helpful to receive from the first meeting with a therapist?",
    AGENDA:
      "What topics or questions feel especially important to bring into that first therapy meeting?",
    SUMMARY_FOR_THERAPIST:
      "Thank you. I've gathered the main structure, and we can now format a readable thought record.",
    END: "The main intake structure is complete.",
  },
};

function uniqueEmotionNames(sessionContext: SessionContext) {
  const { recentEpisode } = deriveCaseDuplicationReadModel(sessionContext);
  return Array.from(
    new Set(
      recentEpisode.emotions
        .map((emotion) => emotion.name.trim())
        .filter(Boolean),
    ),
  );
}

function joinEmotionNames(names: string[], language: UiLanguage) {
  if (names.length === 0) {
    return "";
  }

  if (names.length === 1) {
    return names[0];
  }

  if (names.length === 2) {
    return language === "en" ? `${names[0]} and ${names[1]}` : `${names[0]} и ${names[1]}`;
  }

  const head = names.slice(0, -1).join(", ");
  const tail = names[names.length - 1];
  return language === "en" ? `${head}, and ${tail}` : `${head} и ${tail}`;
}

function buildEmotionIntensityQuestion(
  sessionContext: SessionContext,
  language: UiLanguage,
): string {
  const emotionNames = uniqueEmotionNames(sessionContext);
  const needsClarification = sessionContext.runtime.intake.emotionClarificationNeeded;

  if (emotionNames.length === 0) {
    return language === "en"
      ? "What emotions did you feel in that moment?"
      : "Какие эмоции вы почувствовали в тот момент?";
  }

  if (needsClarification && emotionNames.length > 1) {
    const listed = joinEmotionNames(emotionNames, language);
    return language === "en"
      ? `I noted these emotions: ${listed}. Which emotion does this number refer to? You can answer, for example, "anxiety 50", or rate both right away: "anxiety 50, tension 40".`
      : `Я отметил такие эмоции: ${listed}. К какой эмоции относится это число? Можно ответить, например, «тревога 50», или сразу оценить обе: «тревога 50, напряжение 40».`;
  }

  if (emotionNames.length === 1) {
    return language === "en"
      ? `How intense was ${emotionNames[0]} from 0 to 100 in that moment?`
      : `Насколько интенсивной была ${emotionNames[0]} по шкале от 0 до 100 в тот момент?`;
  }

  if (emotionNames.length <= 3) {
    const listed = joinEmotionNames(emotionNames, language);
    return language === "en"
      ? `I noted these emotions: ${listed}. Which one felt strongest, and how intense was it from 0 to 100? If you'd like, you can rate two or three emotions right away.`
      : `Я отметил такие эмоции: ${listed}. Какая из них ощущалась самой сильной и насколько интенсивной была по шкале от 0 до 100? Если хотите, можно сразу оценить две или три эмоции.`;
  }

  const listed = joinEmotionNames(emotionNames.slice(0, 4), language);
  return language === "en"
    ? `I noted several emotions, including ${listed}. Which one or two felt strongest, and how intense were they from 0 to 100?`
    : `Я отметил несколько эмоций, в том числе ${listed}. Какие одна-две ощущались самыми сильными и насколько интенсивными они были по шкале от 0 до 100?`;
}

function buildThoughtClarificationQuestion(
  sessionContext: SessionContext,
  language: UiLanguage,
) {
  const attempts = sessionContext.runtime.intake.thoughtInquiryCount;

  if (language === "en") {
    if (attempts <= 0) {
      return cbtStageQuestionsByLanguage.en.CBT_THOUGHT ?? "";
    }

    if (attempts === 1) {
      return "If the thought is hard to catch right away, what did this moment seem to mean about you, the situation, or what might happen next?";
    }

    if (attempts === 2) {
      return "If the emotion or tension could speak in words, what might it say?";
    }

    if (attempts === 3) {
      return "What were you most afraid of in that moment?";
    }

    return "What felt most painful or threatening in that moment?";
  }

  if (attempts <= 0) {
    return cbtStageQuestionsByLanguage.ru.CBT_THOUGHT ?? "";
  }

  if (attempts === 1) {
    return "Если мысль трудно уловить сразу, что этот момент как будто значил для вас, для ситуации или для того, что может произойти дальше?";
  }

  if (attempts === 2) {
    return "Если бы эта эмоция или напряжение могли говорить словами, какую фразу они бы сказали?";
  }

  if (attempts === 3) {
    return "Чего вы больше всего боялись в тот момент?";
  }

  return "Что в тот момент было самым болезненным или самым пугающим?";
}

export function buildCbtStageBridge(
  currentStage: SessionStage,
  nextStage: SessionStage,
  language: UiLanguage,
): string | undefined {
  if (language === "en") {
    if (currentStage === "MAIN_COMPLAINT" && nextStage === "EPISODE_SELECTION") {
      return "Thank you, I understand what feels especially important here.";
    }

    if ((currentStage === "EPISODE_SELECTION" || currentStage === "CBT_SITUATION") && nextStage === "CBT_THOUGHT") {
      return "Thank you, that already gives us a clearer sense of the situation.";
    }

    if (currentStage === "CBT_THOUGHT" && nextStage === "CBT_EMOTION") {
      return "I'm following you. Now let's notice what feelings came up around that thought.";
    }

    if (currentStage === "CBT_EMOTION" && nextStage === "CBT_BODY") {
      return "This is already helping the chain come into focus. Now let's look at what happened in your body.";
    }

    if (currentStage === "CBT_BODY" && nextStage === "CBT_BEHAVIOR") {
      return "Thank you. The next important part is what you did afterward.";
    }

    if (currentStage === "CBT_BEHAVIOR" && nextStage === "CBT_CONSEQUENCES") {
      return "I understand. One more important piece is what this gave you right away and what stayed later.";
    }

    if (currentStage === "CBT_CONSEQUENCES" && nextStage === "RISK_SCREENING") {
      return "Before we move on, I'd like to briefly check one safety-related point.";
    }

    if (currentStage === "RISK_SCREENING" && nextStage === "GOALS") {
      return "Thank you for answering that.";
    }

    if (currentStage === "GOALS" && nextStage === "EXPECTATIONS") {
      return "That helps. I'd also like to understand what would feel useful from the first meeting.";
    }

    if (currentStage === "EXPECTATIONS" && nextStage === "AGENDA") {
      return "Good, and one final practical point before we finish the structure.";
    }

    return undefined;
  }

  if (currentStage === "MAIN_COMPLAINT" && nextStage === "EPISODE_SELECTION") {
    return "Спасибо, я понял, что здесь для вас особенно важно.";
  }

  if ((currentStage === "EPISODE_SELECTION" || currentStage === "CBT_SITUATION") && nextStage === "CBT_THOUGHT") {
    return "Спасибо, это уже помогает яснее увидеть саму ситуацию.";
  }

  if (currentStage === "CBT_THOUGHT" && nextStage === "CBT_EMOTION") {
    return "Я вас понял. Теперь давайте заметим, какие чувства поднялись рядом с этой мыслью.";
  }

  if (currentStage === "CBT_EMOTION" && nextStage === "CBT_BODY") {
    return "Хорошо, цепочка уже начинает вырисовываться. Теперь посмотрим, как это откликнулось в теле.";
  }

  if (currentStage === "CBT_BODY" && nextStage === "CBT_BEHAVIOR") {
    return "Спасибо. Следующий важный кусочек - что вы сделали после этого.";
  }

  if (currentStage === "CBT_BEHAVIOR" && nextStage === "CBT_CONSEQUENCES") {
    return "Понял. И еще один важный момент - что это дало сразу и к чему привело потом.";
  }

  if (currentStage === "CBT_CONSEQUENCES" && nextStage === "RISK_SCREENING") {
    return "Прежде чем двигаться дальше, коротко уточню один вопрос, связанный с безопасностью.";
  }

  if (currentStage === "RISK_SCREENING" && nextStage === "GOALS") {
    return "Спасибо, что ответили на это.";
  }

  if (currentStage === "GOALS" && nextStage === "EXPECTATIONS") {
    return "Это помогает. Теперь мне важно понять, что было бы для вас полезно на первой встрече.";
  }

  if (currentStage === "EXPECTATIONS" && nextStage === "AGENDA") {
    return "Хорошо, и еще один последний практический момент перед завершением структуры.";
  }

  return undefined;
}

export function buildCbtQuestionForStage(
  sessionContext: SessionContext,
  stage: SessionStage,
  missingFields: string[],
  language: UiLanguage,
): string {
  if (language === "en") {
    if (stage === "CURRENT_STATE") {
      if (missingFields.includes("currentState.score0to100")) {
        return "If you rate your current state on a scale from 0 to 100, what number fits best right now?";
      }

      return "Which emotions feel most noticeable right now?";
    }

    if (stage === "CBT_EMOTION") {
      return buildEmotionIntensityQuestion(sessionContext, language);
    }

    if (stage === "CBT_THOUGHT") {
      return buildThoughtClarificationQuestion(sessionContext, language);
    }

    if (stage === "CBT_CONSEQUENCES") {
      return "What did this give you right away, and what did it lead to later?";
    }

    return (
      cbtStageQuestionsByLanguage.en[stage] ??
      `Let's clarify the missing information: ${missingFields.join(", ")}`
    );
  }

  if (stage === "CURRENT_STATE") {
    if (missingFields.includes("currentState.score0to100")) {
      return "Если попробовать оценить ваше состояние по шкале от 0 до 100, какое число лучше всего подошло бы сейчас?";
    }

    return "Какие эмоции сейчас ощущаются наиболее заметно?";
  }

  if (stage === "CBT_EMOTION") {
    return buildEmotionIntensityQuestion(sessionContext, language);
  }

  if (stage === "CBT_THOUGHT") {
    return buildThoughtClarificationQuestion(sessionContext, language);
  }

  if (stage === "CBT_CONSEQUENCES") {
    return "Что это дало вам сразу, и к чему это привело позже?";
  }

  return (
    cbtStageQuestionsByLanguage.ru[stage] ??
    `Уточним недостающие данные: ${missingFields.join(", ")}`
  );
}

function asSessionContext(state: DialogueState<CbtIntakeContext>) {
  const seed = createInitialSessionContext();

  return {
    ...seed,
    ...state.context,
    clientName: state.base.clientName,
    risks: state.base.risks,
    unclearPoints: state.base.unclearPoints,
    meta: state.base.meta as SessionContext["meta"],
  };
}

export function buildCbtQuestionFromDialogue(
  params: BuildQuestionParams<CbtIntakeContext>,
) {
  return buildCbtQuestionForStage(
    asSessionContext(params.state),
    params.stageId as SessionStage,
    params.missingFields,
    params.language,
  );
}

export function buildCbtBridgeFromDialogue(
  params: BuildBridgeParams<CbtIntakeContext>,
) {
  return buildCbtStageBridge(
    params.fromStageId as SessionStage,
    params.toStageId as SessionStage,
    params.language,
  );
}




