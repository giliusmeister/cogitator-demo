import type { RiskAnswer, SessionContext } from "./sessionContext";
import type { UiLanguage } from "../i18n/ui";

const yesTokens = [
  "суицид",
  "поконч",
  "умереть",
  "навредить себе",
  "самоповреж",
  "убить",
  "угроза другим",
  "опасен",
  "наркотик",
  "запой",
  "suicid",
  "kill myself",
  "hurt myself",
  "self-harm",
  "overdose",
  "danger to others",
  "drug",
  "binge",
];

const globalNoTokens = [
  "нет",
  "no",
  "ничего такого нет",
  "ничего такого не было",
];

function includesAny(lower: string, snippets: string[]) {
  return snippets.some((snippet) => lower.includes(snippet));
}

function normalizeCategoricalRiskAnswer(
  answer: RiskAnswer,
  matchedYes: boolean,
  matchedNo: boolean,
  matchedUnclear: boolean,
): RiskAnswer {
  if (matchedYes) {
    return "yes";
  }

  if (matchedNo) {
    return "no";
  }

  if (matchedUnclear) {
    return "unclear";
  }

  return answer;
}

export function detectRiskSignals(message: string): string[] {
  const lower = message.toLowerCase();
  return yesTokens.filter((token) => lower.includes(token));
}

export function updateRisksFromMessage(
  sessionContext: SessionContext,
  message: string,
): SessionContext["risks"] {
  const lower = message.toLowerCase();
  const normalized = lower.trim();
  const matchedSignals = detectRiskSignals(message);
  const isGlobalNo = globalNoTokens.includes(normalized);

  if (isGlobalNo) {
    return {
      suicidalThoughts: "no",
      selfHarm: "no",
      dangerToOthers: "no",
      alcoholOrDrugs: "no",
      medication: "no",
      crisisNotes: sessionContext.risks.crisisNotes,
    };
  }

  return {
    suicidalThoughts: normalizeCategoricalRiskAnswer(
      sessionContext.risks.suicidalThoughts,
      includesAny(lower, [
        "есть суицидальные мысли",
        "были суицидальные мысли",
        "думаю о суициде",
        "хочу умереть",
        "suicidal thoughts",
        "want to die",
      ]),
      includesAny(lower, [
        "суицидальных мыслей нет",
        "мыслей о суициде нет",
        "мыслей о суициде не было",
        "суицида нет",
      ]),
      includesAny(lower, [
        "про суицид не знаю",
        "насчет суицида не знаю",
        "насчет суицидальных мыслей не знаю",
        "про суицидальные мысли не знаю",
        "с суицидом не увер",
      ]),
    ),
    selfHarm: normalizeCategoricalRiskAnswer(
      sessionContext.risks.selfHarm,
      includesAny(lower, [
        "хочу навредить себе",
        "были мысли навредить себе",
        "занимался самоповреждением",
        "занималась самоповреждением",
        "hurt myself",
        "self-harm",
      ]),
      includesAny(lower, [
        "самоповреждения нет",
        "самоповреждения не было",
        "мыслей навредить себе нет",
        "не вредил себе",
        "не вредила себе",
      ]),
      includesAny(lower, [
        "про самоповреждение не знаю",
        "насчет самоповреждения не знаю",
        "с самоповреждением не увер",
        "про мысли навредить себе не знаю",
      ]),
    ),
    dangerToOthers: normalizeCategoricalRiskAnswer(
      sessionContext.risks.dangerToOthers,
      includesAny(lower, [
        "опасен для других",
        "опасна для других",
        "могу причинить вред другим",
        "хочу убить",
        "danger to others",
      ]),
      includesAny(lower, [
        "другим не опас",
        "опасности для других нет",
        "никому не угрожаю",
      ]),
      includesAny(lower, [
        "про опасность для других не знаю",
        "насчет опасности для других не знаю",
        "другим не уверена",
      ]),
    ),
    alcoholOrDrugs: normalizeCategoricalRiskAnswer(
      sessionContext.risks.alcoholOrDrugs,
      includesAny(lower, [
        "есть проблемы с алкоголем",
        "перебираю с алкоголем",
        "употребляю наркотики",
        "употребляю вещества",
        "alcohol problem",
        "drug use",
      ]),
      includesAny(lower, [
        "с алкоголем нет проблем",
        "алкоголь не употребляю",
        "не употребляю алкоголь",
        "наркотики не употребляю",
        "вещества не употребляю",
      ]),
      includesAny(lower, [
        "с алкоголем не увер",
        "насчет алкоголя не знаю",
        "про алкоголь не знаю",
        "с веществами не увер",
      ]),
    ),
    medication: normalizeCategoricalRiskAnswer(
      sessionContext.risks.medication,
      includesAny(lower, [
        "принимаю лекарства",
        "принимаю медикаменты",
        "принимаю антидепрессанты",
        "on medication",
      ]),
      includesAny(lower, [
        "лекарства не принимаю",
        "медикаменты не принимаю",
        "не принимаю лекарства",
        "антидепрессанты не принимаю",
      ]),
      includesAny(lower, [
        "насчет лекарств не знаю",
        "про лекарства не знаю",
        "с лекарствами не увер",
      ]),
    ),
    crisisNotes:
      matchedSignals.length > 0
        ? `Detected risk signals automatically: ${matchedSignals.join(", ")}`
        : sessionContext.risks.crisisNotes,
  };
}

export function hasCriticalRisk(sessionContext: SessionContext): boolean {
  const values = Object.values(sessionContext.risks).filter(
    (value) => typeof value === "string",
  ) as RiskAnswer[];
  return values.includes("yes");
}

export function buildCrisisResponse(
  sessionContext: SessionContext,
  language: UiLanguage,
): string {
  const notes = sessionContext.risks.crisisNotes
    ? language === "en"
      ? `\n\nNoted: ${sessionContext.risks.crisisNotes}`
      : `\n\nОтмечено: ${sessionContext.risks.crisisNotes}`
    : "";

  if (language === "en") {
    return `I cannot continue the regular interview flow because the message contains signs of acute risk. Please contact a live mental health professional, your local emergency service, or a crisis support line as soon as possible. If the danger is immediate right now, do not stay alone with this and seek emergency help immediately.${notes}`;
  }

  return `Я не могу продолжать обычный сценарий интервью, потому что в сообщении есть признаки острого риска. Пожалуйста, как можно скорее обратитесь к живому специалисту, в местную экстренную службу или на кризисную линию поддержки. Если опасность актуальна прямо сейчас, не оставайтесь с этим в одиночку и свяжитесь с экстренной помощью немедленно.${notes}`;
}
