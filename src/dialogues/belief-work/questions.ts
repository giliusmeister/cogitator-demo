import type { SessionContext } from "../../cbt/sessionContext";
import type { SessionStage } from "../../cbt/stages";
import type { UiLanguage } from "../../i18n/ui";
import {
  getBeliefAlternativesAttemptCount,
  getBeliefAdvantagesAttemptCount,
  getBeliefEvidenceAgainstAttemptCount,
  getBeliefEvidenceForAttemptCount,
  getBeliefConfidenceAfterAttemptCount,
  getBeliefConfidenceBeforeAttemptCount,
  getBeliefDisadvantagesAttemptCount,
  getDownwardArrowAttemptCount,
  getBeliefWorkThoughtRefs,
  getBeliefTextAttemptCount,
  getBeliefTypeAttemptCount,
  getEffectiveSelectedBeliefThoughtText,
  getSelectedAdaptiveBelief,
  getSelectedBelief,
} from "./runtime";

function formatThoughtList(thoughts: string[]) {
  return thoughts.map((thought, index) => `${index + 1}. ${thought}`).join("\n");
}

function quote(value: string | undefined, language: UiLanguage) {
  if (!value) {
    return language === "en" ? "this item" : "эту формулировку";
  }

  return language === "en" ? `"${value}"` : `«${value}»`;
}

export function buildAdaptiveBeliefClarificationQuestion(
  sessionContext: SessionContext,
  language: UiLanguage,
) {
  const selectedBelief = getSelectedBelief(sessionContext)?.text;

  return language === "en"
    ? `If helpful, try phrasing not a plan of action, but a new belief: not "what I should do", but what more flexible belief about ${quote(selectedBelief, language)} would fit the facts better?`
    : `Если так легче, попробуйте сформулировать не план действий, а новое убеждение: не "что мне делать", а какое более гибкое убеждение о ${quote(selectedBelief, language)} лучше учитывает факты?`;
}

export function buildBeliefHomeworkClarificationQuestion(
  sessionContext: SessionContext,
  language: UiLanguage,
) {
  const selectedBelief = getSelectedBelief(sessionContext)?.text;

  return language === "en"
    ? `If helpful, save not a long reflection, but one concrete homework action around ${quote(selectedBelief, language)}. For example: observe triggers, repeat the new belief once a day, keep a short confirmation diary, or try one small experiment.`
    : `Если так легче, сохраните не длинное рассуждение, а одно конкретное домашнее задание по теме ${quote(selectedBelief, language)}. Например: замечать триггеры, повторять новое убеждение раз в день, вести короткий дневник подтверждений или сделать один маленький эксперимент.`;
}

export const beliefWorkQuestionsByLanguage: Record<UiLanguage, Partial<Record<SessionStage, string>>> = {
  ru: {
    BELIEF_WORK_THOUGHT_PICK: "Какую автоматическую мысль вы хотите взять как вход в работу с убеждением?",
    DOWNWARD_ARROW: "Давайте коротко пройдем по технике «Стрелка вниз». Можно написать ответы по шагам, по одной строке на каждый шаг.",
    BELIEF_TEXT: "Как лучше всего сформулировать убеждение, к которому привела эта цепочка?",
    BELIEF_TYPE: "Это скорее промежуточное убеждение или уже глубинное?",
    BELIEF_CONFIDENCE_BEFORE: "Насколько вы сейчас доверяете этому убеждению? Оцените от 0 до 100%.",
    BELIEF_EVIDENCE_FOR: "Какие факты или наблюдения как будто подтверждают это убеждение?",
    BELIEF_EVIDENCE_AGAINST: "Какие факты говорят против него или показывают, что оно не полностью точное?",
    BELIEF_ALTERNATIVES: "Какие есть более гибкие альтернативные объяснения или взгляды?",
    BELIEF_ADVANTAGES: "Что происходит, если продолжать держаться за это убеждение? Чем оно как будто помогает или что поддерживает?",
    BELIEF_DISADVANTAGES: "Что может измениться, если это убеждение станет менее жестким? Что вы могли бы выиграть?",
    ADAPTIVE_BELIEF: "Как можно сформулировать более адаптивное, гибкое убеждение?",
    ADAPTIVE_BELIEF_CONFIDENCE: "Насколько вы сейчас доверяете новому убеждению? Оцените от 0 до 100%.",
    BELIEF_CONFIDENCE_AFTER: "А насколько вы теперь доверяете старому убеждению? Оцените от 0 до 100%.",
    BELIEF_HOMEWORK: "Какое домашнее задание стоит сохранить по этой теме: наблюдение, повторение нового убеждения, дневник подтверждений или небольшой эксперимент?",
    END: "Спасибо. Основные результаты работы с убеждением собраны.",
  },
  en: {
    BELIEF_WORK_THOUGHT_PICK: "Which automatic thought would you like to use as the entry point for belief work?",
    DOWNWARD_ARROW: "Let's briefly use the downward arrow technique. You can write one line per step.",
    BELIEF_TEXT: "How would you best phrase the belief that this chain leads to?",
    BELIEF_TYPE: "Does this feel more like an intermediate belief or a core belief?",
    BELIEF_CONFIDENCE_BEFORE: "How strongly do you believe this belief right now? Please rate it from 0 to 100%.",
    BELIEF_EVIDENCE_FOR: "What facts or observations seem to support this belief?",
    BELIEF_EVIDENCE_AGAINST: "What facts suggest that it may be incomplete or not fully accurate?",
    BELIEF_ALTERNATIVES: "What more flexible alternative explanations or viewpoints are possible?",
    BELIEF_ADVANTAGES: "What happens if you keep holding this belief? How does it seem to help or what does it maintain?",
    BELIEF_DISADVANTAGES: "What might change if this belief became less rigid? What could you gain?",
    ADAPTIVE_BELIEF: "How could you phrase a more adaptive, flexible belief?",
    ADAPTIVE_BELIEF_CONFIDENCE: "How strongly do you believe the new belief right now? Please rate it from 0 to 100%.",
    BELIEF_CONFIDENCE_AFTER: "And how strongly do you believe the old belief now? Please rate it from 0 to 100%.",
    BELIEF_HOMEWORK: "What homework would be useful to save here: observation, repeating the new belief, a confirmation diary, or a small experiment?",
    END: "Thank you. The main belief work results are collected.",
  },
};

export function buildBeliefWorkQuestion(
  sessionContext: SessionContext,
  stage: SessionStage,
  language: UiLanguage,
): string {
  const selectedThought = getEffectiveSelectedBeliefThoughtText(sessionContext);
  const selectedBelief = getSelectedBelief(sessionContext)?.text;
  const adaptiveBelief = getSelectedAdaptiveBelief(sessionContext)?.text;
  const beliefAlternativesAttemptCount = getBeliefAlternativesAttemptCount(sessionContext);
  const beliefAdvantagesAttemptCount = getBeliefAdvantagesAttemptCount(sessionContext);
  const beliefDisadvantagesAttemptCount = getBeliefDisadvantagesAttemptCount(sessionContext);
  const beliefEvidenceForAttemptCount = getBeliefEvidenceForAttemptCount(sessionContext);
  const beliefEvidenceAgainstAttemptCount = getBeliefEvidenceAgainstAttemptCount(sessionContext);
  const beliefConfidenceBeforeAttemptCount = getBeliefConfidenceBeforeAttemptCount(sessionContext);
  const beliefConfidenceAfterAttemptCount = getBeliefConfidenceAfterAttemptCount(sessionContext);
  const downwardArrowAttemptCount = getDownwardArrowAttemptCount(sessionContext);
  const beliefTextAttemptCount = getBeliefTextAttemptCount(sessionContext);
  const beliefTypeAttemptCount = getBeliefTypeAttemptCount(sessionContext);

  if (stage === "BELIEF_WORK_THOUGHT_PICK") {
    const thoughts = getBeliefWorkThoughtRefs(sessionContext).map((thought) => thought.text);
    if (thoughts.length <= 1) {
      return language === "en"
        ? `We'll work from this automatic thought: ${thoughts[0] ?? "the selected thought"}.`
        : `Будем работать от такой автоматической мысли: ${thoughts[0] ?? "выбранной мысли"}.`;
    }

    return `${beliefWorkQuestionsByLanguage[language].BELIEF_WORK_THOUGHT_PICK}\n\n${formatThoughtList(thoughts)}`;
  }

  if (stage === "DOWNWARD_ARROW") {
    if (downwardArrowAttemptCount > 0) {
      return language === "en"
        ? `Let's structure it step by step from the thought ${quote(selectedThought, language)}. You can reply with 2-4 short lines, for example:\nIf this is true, then...\nThis means...\nThe worst part is...\nThis says about me...`
        : `Давайте разложим это по шагам от мысли ${quote(selectedThought, language)}. Можно ответить 2-4 короткими строками, например:\nЕсли это правда, то...\nЭто означает...\nСамое плохое в этом...\nЭто говорит обо мне...`;
    }

    return language === "en"
      ? `Let's use the thought ${quote(selectedThought, language)} and move downward. You can reply line by line, for example:\nIf this is true, then...\nThis means...\nThe worst part is...\nThis says about me...`
      : `Возьмем мысль ${quote(selectedThought, language)} и чуть углубимся. Можно ответить по строкам, например:\nЕсли это правда, то...\nЭто означает...\nСамое плохое в этом...\nЭто говорит обо мне...`;
  }

  if (stage === "BELIEF_TEXT") {
    if (beliefTextAttemptCount > 0) {
      return language === "en"
        ? `Let's make it more concrete. Try to phrase it as a short belief sentence under the thought ${quote(selectedThought, language)}. For example: "I am not valuable enough", "If I do not cope perfectly, I will be rejected", or "My worth depends on how I perform".`
        : `Давайте сделаем это конкретнее. Попробуйте сформулировать это как короткое убеждение под мыслью ${quote(selectedThought, language)}. Например: «со мной что-то не так», «если я не справляюсь идеально, меня отвергнут» или «моя ценность зависит от того, как я справляюсь».`;
    }

    return language === "en"
      ? `How would you phrase the belief that seems to sit underneath the thought ${quote(selectedThought, language)}?`
      : `Как можно сформулировать убеждение, которое как будто лежит под мыслью ${quote(selectedThought, language)}?`;
  }

  if (stage === "BELIEF_TYPE") {
    if (beliefTypeAttemptCount > 0) {
      return language === "en"
        ? `Let's make it simpler. Does the belief ${quote(selectedBelief, language)} sound more like a deep view about yourself or the world, or more like a rule, expectation, or assumption? For example: "I am not good enough" is more core, while "I must always manage everything perfectly" is more intermediate.`
        : `Давайте упростим. Убеждение ${quote(selectedBelief, language)} больше похоже на глубинное представление о себе или мире, или скорее на правило, ожидание, установку? Например: «со мной что-то не так» - ближе к глубинному, а «я должен всегда все делать идеально» - скорее к промежуточному.`;
    }

    return language === "en"
      ? `Would you call the belief ${quote(selectedBelief, language)} more intermediate or more core?`
      : `Убеждение ${quote(selectedBelief, language)} больше похоже на промежуточное или уже на глубинное?`;
  }

  if (stage === "BELIEF_CONFIDENCE_BEFORE") {
    if (beliefConfidenceBeforeAttemptCount > 0) {
      return language === "en"
        ? `You can answer with just a number from 0 to 100 for the belief ${quote(selectedBelief, language)}. For example: 30 means "I believe it a little", 70 means "quite strongly", and 95 means "almost completely".`
        : `Можно ответить просто числом от 0 до 100 про убеждение ${quote(selectedBelief, language)}. Например: 30 - «верю слабо», 70 - «довольно сильно», 95 - «почти полностью».`;
    }

    return language === "en"
      ? `How strongly do you believe ${quote(selectedBelief, language)} right now? Please rate it from 0 to 100%.`
      : `Насколько вы сейчас доверяете убеждению ${quote(selectedBelief, language)}? Оцените от 0 до 100%.`;
  }

  if (stage === "BELIEF_EVIDENCE_FOR") {
    if (beliefEvidenceForAttemptCount > 0) {
      return language === "en"
        ? `Try to name 1-3 concrete facts that seem to support the belief ${quote(selectedBelief, language)}. For example: "my manager criticized this result", "I avoided talking about money again", or "I often compare myself with stronger colleagues".`
        : `Попробуйте назвать 1-3 конкретных факта или наблюдения, которые как будто поддерживают убеждение ${quote(selectedBelief, language)}. Например: «руководитель раскритиковал этот результат», «я снова избегал говорить о деньгах» или «я часто сравниваю себя с более сильными коллегами».`;
    }
  }

  if (stage === "BELIEF_EVIDENCE_AGAINST") {
    if (beliefEvidenceAgainstAttemptCount > 0) {
      return language === "en"
        ? `Now try to name 1-3 concrete facts that do not fully fit the belief ${quote(selectedBelief, language)}. For example: "colleagues value my work", "I have handled similar tasks before", or "one difficult situation does not describe me completely".`
        : `А теперь попробуйте назвать 1-3 конкретных факта, которые не совсем укладываются в убеждение ${quote(selectedBelief, language)}. Например: «коллеги ценят мою работу», «раньше я уже справлялся с похожими задачами» или «одна трудная ситуация не описывает меня целиком».`;
    }
  }

  if (stage === "BELIEF_ALTERNATIVES") {
    if (beliefAlternativesAttemptCount > 0) {
      return language === "en"
        ? `Try to phrase 1-3 more flexible alternative explanations for the belief ${quote(selectedBelief, language)}. For example: "this reaction reflects a sensitive topic, not my whole value", "I may lack one skill, but that does not define me", or "one difficult episode is not the whole picture".`
        : `Попробуйте сформулировать 1-3 более гибких альтернативных объяснения для убеждения ${quote(selectedBelief, language)}. Например: «эта реакция говорит о чувствительной теме, а не о моей полной ценности», «мне может не хватать одного навыка, но это не определяет меня целиком» или «один трудный эпизод - это не вся картина».`;
    }
  }

  if (stage === "BELIEF_ADVANTAGES") {
    if (beliefAdvantagesAttemptCount > 0) {
      return language === "en"
        ? `Try to name 1-3 concrete ways the belief ${quote(selectedBelief, language)} seems to help or protect you. For example: "it keeps me alert", "it pushes me to prepare more carefully", or "it feels like protection from criticism".`
        : `Попробуйте назвать 1-3 конкретных способа, как убеждение ${quote(selectedBelief, language)} как будто помогает или защищает вас. Например: «это держит меня в тонусе», «это заставляет меня готовиться тщательнее» или «так я пытаюсь защититься от критики».`;
    }
  }

  if (stage === "BELIEF_DISADVANTAGES") {
    if (beliefDisadvantagesAttemptCount > 0) {
      return language === "en"
        ? `Now try to name 1-3 concrete costs of holding the belief ${quote(selectedBelief, language)}. For example: "I get more anxious", "I postpone important conversations", or "I devalue my own progress".`
        : `А теперь попробуйте назвать 1-3 конкретные цены или потери от убеждения ${quote(selectedBelief, language)}. Например: «я чаще тревожусь», «откладываю важные разговоры» или «обесцениваю собственные достижения».`;
    }
  }

  if (stage === "ADAPTIVE_BELIEF_CONFIDENCE") {
    return language === "en"
      ? `How strongly do you believe the new belief ${quote(adaptiveBelief, language)} right now? Please rate it from 0 to 100%.`
      : `Насколько вы сейчас доверяете новому убеждению ${quote(adaptiveBelief, language)}? Оцените от 0 до 100%.`;
  }

  if (stage === "BELIEF_CONFIDENCE_AFTER") {
    if (beliefConfidenceAfterAttemptCount > 0) {
      return language === "en"
        ? `You can also answer here with just one number from 0 to 100 for the old belief ${quote(selectedBelief, language)}. For example: 20 means it feels much weaker now, 50 means it still partly holds, and 80 means it still feels quite convincing.`
        : `Здесь тоже можно ответить просто одним числом от 0 до 100 про старое убеждение ${quote(selectedBelief, language)}. Например: 20 - «теперь оно заметно слабее», 50 - «частично все еще верю», 80 - «все еще ощущается довольно убедительным».`;
    }

    return language === "en"
      ? `And how strongly do you believe the old belief ${quote(selectedBelief, language)} now? Please rate it from 0 to 100%.`
      : `А насколько вы теперь доверяете старому убеждению ${quote(selectedBelief, language)}? Оцените от 0 до 100%.`;
  }

  return beliefWorkQuestionsByLanguage[language][stage] ?? "";
}

export function buildBeliefWorkBridge(
  currentStage: SessionStage,
  nextStage: SessionStage,
  language: UiLanguage,
) {
  if (language === "en") {
    if (currentStage === "BELIEF_WORK_THOUGHT_PICK" && nextStage === "DOWNWARD_ARROW") {
      return "Good. Let's use that thought as the starting point.";
    }
    if (currentStage === "DOWNWARD_ARROW" && nextStage === "BELIEF_TEXT") {
      return "That gives us enough depth to name the underlying belief.";
    }
    if (currentStage === "BELIEF_TYPE" && nextStage === "BELIEF_CONFIDENCE_BEFORE") {
      return "Good. Let's see how convincing this belief feels right now.";
    }
    if (currentStage === "BELIEF_DISADVANTAGES" && nextStage === "ADAPTIVE_BELIEF") {
      return "Now we have enough material to build a more adaptive belief.";
    }
    if (currentStage === "ADAPTIVE_BELIEF_CONFIDENCE" && nextStage === "BELIEF_CONFIDENCE_AFTER") {
      return "Now let's compare that with how strong the old belief still feels.";
    }
    if (currentStage === "BELIEF_CONFIDENCE_AFTER" && nextStage === "BELIEF_HOMEWORK") {
      return "One last step is to save a concrete follow-up.";
    }
    return undefined;
  }

  if (currentStage === "BELIEF_WORK_THOUGHT_PICK" && nextStage === "DOWNWARD_ARROW") {
    return "Хорошо, возьмем эту мысль как отправную точку.";
  }
  if (currentStage === "DOWNWARD_ARROW" && nextStage === "BELIEF_TEXT") {
    return "Этого уже достаточно, чтобы назвать лежащее под ней убеждение.";
  }
  if (currentStage === "BELIEF_TYPE" && nextStage === "BELIEF_CONFIDENCE_BEFORE") {
    return "Хорошо. Теперь посмотрим, насколько убедительным сейчас ощущается это убеждение.";
  }
  if (currentStage === "BELIEF_DISADVANTAGES" && nextStage === "ADAPTIVE_BELIEF") {
    return "Теперь у нас достаточно материала, чтобы собрать более адаптивное убеждение.";
  }
  if (currentStage === "ADAPTIVE_BELIEF_CONFIDENCE" && nextStage === "BELIEF_CONFIDENCE_AFTER") {
    return "А теперь сравним это с тем, насколько сильным еще остается старое убеждение.";
  }
  if (currentStage === "BELIEF_CONFIDENCE_AFTER" && nextStage === "BELIEF_HOMEWORK") {
    return "И последний шаг - сохранить конкретное продолжение работы.";
  }

  return undefined;
}
