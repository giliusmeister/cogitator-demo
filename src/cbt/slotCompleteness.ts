import type { SlotId, SlotState } from "./slotModel";
import { isSlotEmpty, isSlotFilled, REQUIRED_SLOTS_FOR_INTAKE } from "./slotModel";
import type { SessionStage } from "./stages";

const SLOT_TO_STAGE_FIELDS: Record<SlotId, string[]> = {
  situation: ["recentEpisode.situation"],
  thought: ["recentEpisode.thoughts"],
  emotion: ["recentEpisode.emotions"],
  body: ["recentEpisode.bodyReactions"],
  behavior: ["recentEpisode.behavior"],
  consequences: [
    "recentEpisode.shortTermConsequences",
    "recentEpisode.longTermConsequences",
  ],
};

export function isSlotStateInitialized(slotState: SlotState): boolean {
  return Object.values(slotState.slots).some((slot) => slot.status !== "empty");
}

export function getSlotMissingFields(
  slotState: SlotState,
  thoughtDeferralCount: number = 0,
): string[] {
  if (!isSlotStateInitialized(slotState)) {
    return REQUIRED_SLOTS_FOR_INTAKE.flatMap((id) => SLOT_TO_STAGE_FIELDS[id]);
  }

  const missing: string[] = [];

  for (const slotId of REQUIRED_SLOTS_FOR_INTAKE) {
    if (slotId === "thought" && thoughtDeferralCount >= 2) {
      continue;
    }

    if (isSlotEmpty(slotState, slotId)) {
      missing.push(...SLOT_TO_STAGE_FIELDS[slotId]);
    }
  }

  return missing;
}

export function isSlotIntakeComplete(
  slotState: SlotState,
  thoughtDeferralCount: number = 0,
): boolean {
  if (thoughtDeferralCount >= 2) {
    return REQUIRED_SLOTS_FOR_INTAKE
      .filter((id) => id !== "thought")
      .every((id) => isSlotFilled(slotState, id));
  }

  return REQUIRED_SLOTS_FOR_INTAKE.every((id) => isSlotFilled(slotState, id));
}

export function getSlotFieldsForStage(stage: SessionStage): string[] {
  const stageToSlot: Partial<Record<SessionStage, SlotId>> = {
    CBT_SITUATION: "situation",
    CBT_THOUGHT: "thought",
    CBT_EMOTION: "emotion",
    CBT_BODY: "body",
    CBT_BEHAVIOR: "behavior",
    CBT_CONSEQUENCES: "consequences",
  };

  const slotId = stageToSlot[stage];
  if (!slotId) {
    return [];
  }

  return SLOT_TO_STAGE_FIELDS[slotId];
}
