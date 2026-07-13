import type { MissingFieldsParams } from "../../dialogue-core/types";
import { deriveCaseDuplicationReadModel } from "../../cbt/caseModelV3Runtime";
import type { SessionContext } from "../../cbt/sessionContext";
import type { SessionStage } from "../../cbt/stages";
import { getSlotMissingFields, isSlotStateInitialized } from "../../cbt/slotCompleteness";
import type { CbtIntakeContext } from "./types";

export const cbtRequiredFieldsByStage: Partial<Record<SessionStage, string[]>> = {
  MAIN_COMPLAINT: ["mainComplaint.text"],
  EPISODE_SELECTION: ["recentEpisode.situation"],
  CBT_THOUGHT: ["recentEpisode.thoughts"],
  CBT_EMOTION: ["recentEpisode.emotions"],
  CBT_BODY: ["recentEpisode.bodyReactions"],
  CBT_BEHAVIOR: ["recentEpisode.behavior"],
  CBT_CONSEQUENCES: [
    "recentEpisode.shortTermConsequences",
    "recentEpisode.longTermConsequences",
  ],
  RISK_SCREENING: [
    "risks.suicidalThoughts",
    "risks.selfHarm",
    "risks.dangerToOthers",
    "risks.alcoholOrDrugs",
    "risks.medication",
  ],
  GOALS: ["goals"],
  EXPECTATIONS: ["expectations.fromTherapy"],
  AGENDA: ["agendaItems"],
};

function getValue(obj: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((acc, key) => {
    if (acc && typeof acc === "object" && key in acc) {
      return (acc as Record<string, unknown>)[key];
    }

    return undefined;
  }, obj);
}

function hasValue(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.length > 0;
  }

  if (value === null || value === undefined) {
    return false;
  }

  if (typeof value === "string") {
    return value.trim().length > 0;
  }

  return true;
}

function getEmotionMissingFields(sessionContext: SessionContext): string[] {
  const { recentEpisode } = deriveCaseDuplicationReadModel(sessionContext);
  const emotions = recentEpisode.emotions;

  if (emotions.length === 0) {
    return ["recentEpisode.emotions"];
  }

  const hasAnyIntensity = emotions.some(
    (emotion) =>
      typeof emotion.intensity0to100 === "number" &&
      Number.isFinite(emotion.intensity0to100),
  );

  return hasAnyIntensity ? [] : ["recentEpisode.emotionsIntensity"];
}

function getRiskMissingFields(sessionContext: SessionContext): string[] {
  const riskEntries: Array<[string, SessionContext["risks"][keyof SessionContext["risks"]]]> = [
    ["risks.suicidalThoughts", sessionContext.risks.suicidalThoughts],
    ["risks.selfHarm", sessionContext.risks.selfHarm],
    ["risks.dangerToOthers", sessionContext.risks.dangerToOthers],
    ["risks.alcoholOrDrugs", sessionContext.risks.alcoholOrDrugs],
    ["risks.medication", sessionContext.risks.medication],
  ];

  return riskEntries
    .filter(([, value]) => value === "unknown" || value === "unclear")
    .map(([field]) => field);
}

const CBT_INTAKE_STAGES: SessionStage[] = [
  "EPISODE_SELECTION",
  "CBT_SITUATION",
  "CBT_THOUGHT",
  "CBT_EMOTION",
  "CBT_BODY",
  "CBT_BEHAVIOR",
  "CBT_CONSEQUENCES",
];

export function getCbtMissingFields(
  sessionContext: SessionContext,
  stage: SessionStage,
): string[] {
  if (stage === "RISK_SCREENING") {
    return getRiskMissingFields(sessionContext);
  }

  const slotState = sessionContext.runtime.intake.slotState;
  if (CBT_INTAKE_STAGES.includes(stage) && isSlotStateInitialized(slotState)) {
    return getSlotMissingFields(
      slotState,
      sessionContext.runtime.intake.thoughtInquiryCount,
    );
  }

  if (stage === "CBT_THOUGHT") {
    const { recentEpisode } = deriveCaseDuplicationReadModel(sessionContext);
    if (recentEpisode.thoughts.length > 0) {
      return [];
    }

    if (sessionContext.runtime.intake.thoughtStatus === "deferred") {
      return [];
    }

    return ["recentEpisode.thoughts"];
  }

  if (stage === "CBT_EMOTION") {
    return getEmotionMissingFields(sessionContext);
  }

  const required = cbtRequiredFieldsByStage[stage] ?? [];
  const duplicationReadModel = deriveCaseDuplicationReadModel(sessionContext);
  const stateLikeSessionContext = {
    ...sessionContext,
    mainComplaint: duplicationReadModel.mainComplaint,
    recentEpisode: duplicationReadModel.recentEpisode,
    goals: duplicationReadModel.goals,
  };

  return required.filter((field) => !hasValue(getValue(stateLikeSessionContext, field)));
}

export function getCbtMissingFieldsFromDialogue(
  params: MissingFieldsParams<CbtIntakeContext>,
): string[] {
  const stateLikeSessionContext = {
    ...params.state.context,
    risks: params.state.base.risks,
  } as SessionContext;

  return getCbtMissingFields(
    stateLikeSessionContext,
    params.stageId as SessionStage,
  );
}
