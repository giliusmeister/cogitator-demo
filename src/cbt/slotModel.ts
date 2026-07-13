export type SlotId =
  | "situation"
  | "thought"
  | "emotion"
  | "body"
  | "behavior"
  | "consequences";

export type SlotFillStatus = "empty" | "partial" | "filled";

export type Provenance = "reported" | "inferred" | "hypothesis" | "unknown";

export type RawStatementKind = "emotion" | "state" | "metaphor" | "interpretation" | "thought-like" | "unknown";

export interface RawStatement {
  text: string;
  kind: RawStatementKind;
}

export interface EpisodeSlot {
  id: SlotId;
  status: SlotFillStatus;
  provenance: Provenance;
  rawStatements: RawStatement[];
}

export interface SlotState {
  slots: Record<SlotId, EpisodeSlot>;
}

const slotIds: SlotId[] = [
  "situation",
  "thought",
  "emotion",
  "body",
  "behavior",
  "consequences",
];

function createSlot(id: SlotId): EpisodeSlot {
  return {
    id,
    status: "empty",
    provenance: "unknown",
    rawStatements: [],
  };
}

export function createEmptySlotState(): SlotState {
  return {
    slots: Object.fromEntries(slotIds.map((id) => [id, createSlot(id)])) as Record<SlotId, EpisodeSlot>,
  };
}

export function getSlotStatus(slotState: SlotState, slotId: SlotId): SlotFillStatus {
  return slotState.slots[slotId].status;
}

export function isSlotFilled(slotState: SlotState, slotId: SlotId): boolean {
  return slotState.slots[slotId].status === "filled";
}

export function isSlotEmpty(slotState: SlotState, slotId: SlotId): boolean {
  return slotState.slots[slotId].status === "empty";
}

export function getSlotCompleteness(slotState: SlotState): { filled: number; total: number; empty: SlotId[] } {
  const filled = slotIds.filter((id) => slotState.slots[id].status === "filled").length;
  const empty = slotIds.filter((id) => slotState.slots[id].status !== "filled");
  return { filled, total: slotIds.length, empty };
}

export function updateSlot(
  slotState: SlotState,
  slotId: SlotId,
  update: Partial<Pick<EpisodeSlot, "status" | "provenance">> & { addRawStatement?: RawStatement },
): SlotState {
  const current = slotState.slots[slotId];
  const rawStatements = update.addRawStatement
    ? [...current.rawStatements, update.addRawStatement]
    : current.rawStatements;

  return {
    slots: {
      ...slotState.slots,
      [slotId]: {
        ...current,
        status: update.status ?? current.status,
        provenance: update.provenance ?? current.provenance,
        rawStatements,
      },
    },
  };
}

export function markSlotFilled(
  slotState: SlotState,
  slotId: SlotId,
  provenance: Provenance = "reported",
): SlotState {
  return updateSlot(slotState, slotId, { status: "filled", provenance });
}

export function markSlotPartial(
  slotState: SlotState,
  slotId: SlotId,
  provenance: Provenance = "reported",
): SlotState {
  const current = slotState.slots[slotId];
  if (current.status === "filled") {
    return slotState;
  }
  return updateSlot(slotState, slotId, { status: "partial", provenance });
}

export function allSlotsFilled(slotState: SlotState): boolean {
  return slotIds.every((id) => slotState.slots[id].status === "filled");
}

export const REQUIRED_SLOTS_FOR_INTAKE: SlotId[] = [
  "situation",
  "thought",
  "emotion",
  "body",
  "behavior",
  "consequences",
];

export function isIntakeComplete(slotState: SlotState): boolean {
  return REQUIRED_SLOTS_FOR_INTAKE.every((id) => slotState.slots[id].status === "filled");
}
