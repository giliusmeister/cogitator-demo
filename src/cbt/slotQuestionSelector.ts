import type { SlotId, SlotState } from "./slotModel";
import { isSlotEmpty } from "./slotModel";

export interface NextSlotDecision {
  nextSlot: SlotId;
  reason: "empty" | "partial" | "all-filled";
}

const SLOT_PRIORITY: SlotId[] = [
  "situation",
  "thought",
  "emotion",
  "body",
  "behavior",
  "consequences",
];

export function selectNextSlot(
  slotState: SlotState,
  thoughtDeferralCount: number = 0,
): NextSlotDecision | null {
  for (const slotId of SLOT_PRIORITY) {
    if (slotId === "thought" && thoughtDeferralCount >= 2) {
      continue;
    }

    if (isSlotEmpty(slotState, slotId)) {
      return { nextSlot: slotId, reason: "empty" };
    }
  }

  for (const slotId of SLOT_PRIORITY) {
    if (slotId === "thought" && thoughtDeferralCount >= 2) {
      continue;
    }

    if (slotState.slots[slotId].status === "partial") {
      return { nextSlot: slotId, reason: "partial" };
    }
  }

  return null;
}

export function shouldAskForEmotionIntensity(slotState: SlotState): boolean {
  const emotionSlot = slotState.slots.emotion;
  if (emotionSlot.status === "empty") {
    return false;
  }

  return emotionSlot.rawStatements.some(
    (stmt) => stmt.kind === "emotion" || stmt.kind === "state",
  ) && emotionSlot.status !== "filled";
}
