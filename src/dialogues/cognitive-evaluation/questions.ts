import type { SessionContext } from "../../cbt/sessionContext";
import type { SessionStage } from "../../cbt/stages";
import type { UiLanguage } from "../../i18n/ui";
import { deriveCaseDuplicationReadModel } from "../../cbt/caseModelV3Runtime";
import {
  getCognitiveEvaluationThoughtRefs,
  getEffectiveSelectedThoughtId,
  getEffectiveSelectedThoughtText,
  getSelectedAdaptiveThought,
} from "./runtime";

function formatThoughtList(thoughts: string[], language: UiLanguage) {
  return thoughts
    .map((thought, index) => `${index + 1}. ${thought}`)
    .join(language === "en" ? "\n" : "\n");
}

function usefulnessOptions(language: UiLanguage) {
  return language === "en"
    ? "Does it help, partly help, stay neutral, or mostly get in the way?"
    : "Она помогает, частично помогает, остается нейтральной или в основном мешает?";
}

export function buildUsefulnessClarificationQuestion(
  sessionContext: SessionContext,
  language: UiLanguage,
) {
  const selectedThought = getEffectiveSelectedThoughtText(sessionContext);

  return language === "en"
    ? `If it is hard to answer exactly, you can put it more simply: does the thought ${quoteThought(selectedThought, language)} mostly help, mostly get in the way, or does it rather not affect you much?`
    : `Если так легче, можно ответить проще: мысль ${quoteThought(selectedThought, language)} скорее помогает, скорее мешает или больше почти не влияет на вас?`;
}

export function buildAdaptiveThoughtClarificationQuestion(
  sessionContext: SessionContext,
  language: UiLanguage,
) {
  const selectedThought = getEffectiveSelectedThoughtText(sessionContext);

  return language === "en"
    ? `If helpful, try phrasing not a plan of action, but a new view of the situation: instead of "what I should do", what more balanced thought about ${quoteThought(selectedThought, language)} could fit the facts better?`
    : `Если так легче, попробуйте сформулировать не план действий, а новый взгляд на ситуацию: не "что мне делать", а какая более сбалансированная мысль о ${quoteThought(selectedThought, language)} лучше учитывает факты?`;
}

function quoteThought(thought: string | undefined, language: UiLanguage) {
  if (!thought) {
    return language === "en" ? "this thought" : "эту мысль";
  }

  return language === "en" ? `"${thought}"` : `«${thought}»`;
}

function joinEmotionNames(names: string[], language: UiLanguage) {
  if (names.length === 0) {
    return language === "en" ? "the same emotions" : "те же эмоции";
  }

  return names.join(language === "en" ? ", " : ", ");
}

function buildThoughtProgressLabel(sessionContext: SessionContext, language: UiLanguage) {
  const thoughts = getCognitiveEvaluationThoughtRefs(sessionContext);
  const selectedThoughtId = getEffectiveSelectedThoughtId(sessionContext);

  if (thoughts.length <= 1 || !selectedThoughtId) {
    return undefined;
  }

  const currentIndex = thoughts.findIndex((thought) => thought.id === selectedThoughtId);
  if (currentIndex < 0) {
    return undefined;
  }

  return language === "en"
    ? `Thought ${currentIndex + 1} of ${thoughts.length}`
    : `Мысль ${currentIndex + 1} из ${thoughts.length}`;
}

export const cognitiveEvaluationQuestionsByLanguage: Record<UiLanguage, Partial<Record<SessionStage, string>>> = {
  ru: {
    THOUGHT_PICK: "Мы записали несколько автоматических мыслей. С какой из них вы хотели бы поработать сейчас?",
    BELIEF_BEFORE: "Насколько вы сейчас верите этой мысли? Оцените от 0 до 100%.",
    EVIDENCE_FOR: "Какие факты, события или наблюдения действительно говорят в пользу этой мысли? Важно назвать именно факты.",
    EVIDENCE_AGAINST: "Какие факты говорят о том, что эта мысль может быть не совсем точной или неполной?",
    ALTERNATIVE_EXPLANATIONS: "Какие еще существуют возможные объяснения произошедшего? Можно ли объяснить ситуацию как-то иначе?",
    DISTANCING: "Представьте, что в такой же ситуации оказался ваш хороший знакомый. Что бы вы сказали ему?",
    USEFULNESS_CHECK: "Помогает ли вам эта мысль справляться с ситуацией или скорее мешает?",
    ADAPTIVE_THOUGHT: "Если учесть все сказанное, как можно сформулировать более сбалансированную мысль? Постарайтесь, чтобы она учитывала факты, не игнорировала трудности и не была чрезмерно категоричной.",
    BELIEF_ADAPTIVE: "Насколько вы сейчас доверяете этой более сбалансированной мысли? Оцените от 0 до 100%.",
    BELIEF_AFTER: "Насколько вы сейчас доверяете первоначальной мысли? Оцените от 0 до 100%.",
    EMOTION_RECHECK: "Если снова представить ту ситуацию, как сейчас изменились ваши чувства? Можно назвать эмоции и по возможности оценить их интенсивность от 0 до 100.",
    START: "",
    CONSENT_AND_FRAME: "",
    CURRENT_STATE: "",
    MAIN_COMPLAINT: "",
    EPISODE_SELECTION: "",
    CBT_SITUATION: "",
    CBT_THOUGHT: "",
    CBT_EMOTION: "",
    CBT_BODY: "",
    CBT_BEHAVIOR: "",
    CBT_CONSEQUENCES: "",
    RISK_SCREENING: "",
    GOALS: "",
    EXPECTATIONS: "",
    AGENDA: "",
    SUMMARY_FOR_THERAPIST: "",
    END: "Спасибо. Основные элементы оценки мысли собраны.",
  },
  en: {
    THOUGHT_PICK: "We wrote down several automatic thoughts. Which one would you like to work with right now?",
    BELIEF_BEFORE: "How strongly do you believe this thought right now? Please rate it from 0 to 100%.",
    EVIDENCE_FOR: "What facts, events, or observations genuinely support this thought? Please focus on facts rather than explanations.",
    EVIDENCE_AGAINST: "What facts suggest that this thought may be incomplete or not entirely accurate?",
    ALTERNATIVE_EXPLANATIONS: "What other possible explanations are there for what happened? Could the situation be understood in another way?",
    DISTANCING: "Imagine that a good friend were in the same situation. What would you say to them?",
    USEFULNESS_CHECK: "Does this thought help you deal with the situation, or does it mostly get in the way?",
    ADAPTIVE_THOUGHT: "Taking everything into account, how could you phrase a more balanced thought? Try to make it fact-based, realistic about difficulties, and less absolute.",
    BELIEF_ADAPTIVE: "How strongly do you believe this more balanced thought right now? Please rate it from 0 to 100%.",
    BELIEF_AFTER: "How strongly do you believe the original thought now? Please rate it from 0 to 100%.",
    EMOTION_RECHECK: "If you imagine that situation again, how have your feelings changed now? You can name the emotions and, if possible, rate them from 0 to 100.",
    START: "",
    CONSENT_AND_FRAME: "",
    CURRENT_STATE: "",
    MAIN_COMPLAINT: "",
    EPISODE_SELECTION: "",
    CBT_SITUATION: "",
    CBT_THOUGHT: "",
    CBT_EMOTION: "",
    CBT_BODY: "",
    CBT_BEHAVIOR: "",
    CBT_CONSEQUENCES: "",
    RISK_SCREENING: "",
    GOALS: "",
    EXPECTATIONS: "",
    AGENDA: "",
    SUMMARY_FOR_THERAPIST: "",
    END: "Thank you. The main pieces of the thought evaluation are now collected.",
  },
};

export function buildCognitiveEvaluationQuestion(
  sessionContext: SessionContext,
  stage: SessionStage,
  language: UiLanguage,
): string {
  const selectedThought = getEffectiveSelectedThoughtText(sessionContext);
  const balancedThought = getSelectedAdaptiveThought(sessionContext)?.text;
  const { recentEpisode } = deriveCaseDuplicationReadModel(sessionContext);
  const emotionNames = recentEpisode.emotions.map((item) => item.name);
  const thoughtProgressLabel = buildThoughtProgressLabel(sessionContext, language);
  const withProgress = (question: string) =>
    thoughtProgressLabel ? `${thoughtProgressLabel}\n\n${question}` : question;

  if (stage === "THOUGHT_PICK") {
    const thoughts = getCognitiveEvaluationThoughtRefs(sessionContext).map((thought) => thought.text);
    if (thoughts.length <= 1) {
      const singleThought = thoughts[0] ?? selectedThought;
      return language === "en"
        ? `We'll work with this automatic thought: ${singleThought ?? "the selected thought"}.`
        : `Будем разбирать такую автоматическую мысль: ${singleThought ?? "выбранную мысль"}.`;
    }

    return `${cognitiveEvaluationQuestionsByLanguage[language].THOUGHT_PICK}\n\n${formatThoughtList(thoughts, language)}`;
  }

  if (stage === "BELIEF_BEFORE") {
    return withProgress(language === "en"
      ? `How strongly do you believe the thought ${quoteThought(selectedThought, language)} right now? Please rate it from 0 to 100%.`
      : `Насколько вы сейчас верите мысли ${quoteThought(selectedThought, language)}? Оцените от 0 до 100%.`);
  }

  if (stage === "EVIDENCE_FOR") {
    return withProgress(language === "en"
      ? `What facts, events, or observations genuinely support the thought ${quoteThought(selectedThought, language)}? Please focus on facts rather than explanations.`
      : `Какие факты, события или наблюдения действительно говорят в пользу мысли ${quoteThought(selectedThought, language)}? Важно назвать именно факты.`);
  }

  if (stage === "EVIDENCE_AGAINST") {
    return withProgress(language === "en"
      ? `What facts suggest that the thought ${quoteThought(selectedThought, language)} may be incomplete or not entirely accurate?`
      : `Какие факты говорят о том, что мысль ${quoteThought(selectedThought, language)} может быть не совсем точной или неполной?`);
  }

  if (stage === "ALTERNATIVE_EXPLANATIONS") {
    return withProgress(language === "en"
      ? `What other possible explanations are there for what happened besides the thought ${quoteThought(selectedThought, language)}? Could the situation be understood in another way?`
      : `Какие еще существуют возможные объяснения произошедшего, кроме мысли ${quoteThought(selectedThought, language)}? Можно ли объяснить ситуацию как-то иначе?`);
  }

  if (stage === "DISTANCING") {
    return withProgress(language === "en"
      ? `Imagine that a good friend had the thought ${quoteThought(selectedThought, language)} in the same situation. What would you say to them?`
      : `Представьте, что в такой же ситуации у вашего хорошего знакомого появилась мысль ${quoteThought(selectedThought, language)}. Что бы вы сказали ему?`);
  }

  if (stage === "USEFULNESS_CHECK") {
    return withProgress(language === "en"
      ? `Does the thought ${quoteThought(selectedThought, language)} help you deal with the situation, or does it mostly get in the way? ${usefulnessOptions(language)}`
      : `Помогает ли вам мысль ${quoteThought(selectedThought, language)} справляться с ситуацией или скорее мешает? ${usefulnessOptions(language)}`);
  }

  if (stage === "ADAPTIVE_THOUGHT") {
    return withProgress(language === "en"
      ? `Taking everything into account around the thought ${quoteThought(selectedThought, language)}, how could you phrase a more balanced thought? Try to make it fact-based, realistic about difficulties, and less absolute.`
      : `Если учесть все сказанное о мысли ${quoteThought(selectedThought, language)}, как можно сформулировать более сбалансированную мысль? Постарайтесь, чтобы она учитывала факты, не игнорировала трудности и не была чрезмерно категоричной.`);
  }

  if (stage === "BELIEF_ADAPTIVE") {
    return withProgress(language === "en"
      ? `How strongly do you believe the balanced thought ${quoteThought(balancedThought, language)} right now? Please rate it from 0 to 100%.`
      : `Насколько вы сейчас доверяете более сбалансированной мысли ${quoteThought(balancedThought, language)}? Оцените от 0 до 100%.`);
  }

  if (stage === "BELIEF_AFTER") {
    return withProgress(language === "en"
      ? `How strongly do you believe the original thought ${quoteThought(selectedThought, language)} now? Please rate it from 0 to 100%.`
      : `Насколько вы сейчас доверяете исходной мысли ${quoteThought(selectedThought, language)}? Оцените от 0 до 100%.`);
  }

  if (stage === "EMOTION_RECHECK") {
    return withProgress(language === "en"
      ? `If you imagine the same situation again, how have the emotions ${joinEmotionNames(emotionNames, language)} changed now? You can list each emotion and, if possible, rate it from 0 to 100.`
      : `Если снова представить ту же ситуацию и мысль ${quoteThought(selectedThought, language)}, как сейчас изменились эмоции ${joinEmotionNames(emotionNames, language)}? Лучше перечислить каждую эмоцию отдельно и, если возможно, оценить ее от 0 до 100.`);
  }

  return cognitiveEvaluationQuestionsByLanguage[language][stage] ?? "";
}

export function buildCognitiveEvaluationBridge(
  currentStage: SessionStage,
  nextStage: SessionStage,
  language: UiLanguage,
): string | undefined {
  if (language === "en") {
    if (currentStage === "THOUGHT_PICK" && nextStage === "BELIEF_BEFORE") {
      return "Good, let's take that thought as the focus for this step.";
    }
    if (currentStage === "BELIEF_BEFORE" && nextStage === "EVIDENCE_FOR") {
      return "Thank you. Now let's stay close to the facts that seem to support it.";
    }
    if (currentStage === "EVIDENCE_FOR" && nextStage === "EVIDENCE_AGAINST") {
      return "I see the logic. Now let's look at the facts pointing in the other direction.";
    }
    if (currentStage === "EVIDENCE_AGAINST" && nextStage === "ALTERNATIVE_EXPLANATIONS") {
      return "Good. This gives us enough room to explore other explanations as well.";
    }
    if (currentStage === "ALTERNATIVE_EXPLANATIONS" && nextStage === "DISTANCING") {
      return "Let's add a little distance and compassion to the same situation.";
    }
    if (currentStage === "DISTANCING" && nextStage === "USEFULNESS_CHECK") {
      return "That perspective is important. One more thing to check is how this thought works for you in practice.";
    }
    if (currentStage === "USEFULNESS_CHECK" && nextStage === "ADAPTIVE_THOUGHT") {
      return "Now we can try to put all of this into a more balanced thought.";
    }
    if (currentStage === "ADAPTIVE_THOUGHT" && nextStage === "BELIEF_ADAPTIVE") {
      return "Let's see how convincing this balanced thought feels right now.";
    }
    if (currentStage === "BELIEF_ADAPTIVE" && nextStage === "BELIEF_AFTER") {
      return "Now let's compare that with how convincing the original thought still feels.";
    }
    if (currentStage === "BELIEF_AFTER" && nextStage === "EMOTION_RECHECK") {
      return "And finally, let's check how the emotions shift when you imagine the same situation again.";
    }
    return undefined;
  }

  if (currentStage === "THOUGHT_PICK" && nextStage === "BELIEF_BEFORE") {
    return "Хорошо, возьмем эту мысль как основной фокус на этом шаге.";
  }
  if (currentStage === "BELIEF_BEFORE" && nextStage === "EVIDENCE_FOR") {
    return "Спасибо. Теперь давайте посмотрим на факты, которые как будто подтверждают эту мысль.";
  }
  if (currentStage === "EVIDENCE_FOR" && nextStage === "EVIDENCE_AGAINST") {
    return "Понял. А теперь посмотрим на факты, которые говорят в другую сторону.";
  }
  if (currentStage === "EVIDENCE_AGAINST" && nextStage === "ALTERNATIVE_EXPLANATIONS") {
    return "Хорошо. Это уже дает пространство для других объяснений ситуации.";
  }
  if (currentStage === "ALTERNATIVE_EXPLANATIONS" && nextStage === "DISTANCING") {
    return "Теперь попробуем посмотреть на это чуть более со стороны и с большей доброжелательностью.";
  }
  if (currentStage === "DISTANCING" && nextStage === "USEFULNESS_CHECK") {
    return "Это важный ракурс. Осталось понять, как эта мысль действует на вас на практике.";
  }
  if (currentStage === "USEFULNESS_CHECK" && nextStage === "ADAPTIVE_THOUGHT") {
    return "Теперь можно попробовать собрать более сбалансированную формулировку.";
  }
  if (currentStage === "ADAPTIVE_THOUGHT" && nextStage === "BELIEF_ADAPTIVE") {
    return "Давайте посмотрим, насколько убедительной ощущается новая, более сбалансированная мысль.";
  }
  if (currentStage === "BELIEF_ADAPTIVE" && nextStage === "BELIEF_AFTER") {
    return "А теперь сравним это с тем, насколько все еще убедительной кажется исходная мысль.";
  }
  if (currentStage === "BELIEF_AFTER" && nextStage === "EMOTION_RECHECK") {
    return "И в завершение посмотрим, как на этом фоне меняются чувства, если снова представить ту ситуацию.";
  }

  return undefined;
}
