/**
 * Generic Slot Engine for all CBT protocols.
 *
 * Each protocol defines its own slot types. The engine provides unified
 * status tracking, source attribution, confidence scoring, and lifecycle management.
 */

// ── Core types ──────────────────────────────────────────────────────────────

export type SlotStatus =
  | "empty"
  | "candidate"
  | "confirmed"
  | "declined"
  | "not_applicable"
  | "needs_clarification";

export type SlotSource = "client" | "inferred" | "joint" | "unknown";

export interface Slot<T = unknown> {
  value?: T;
  status: SlotStatus;
  source: SlotSource;
  confidence: number; // 0–1
  updatedAt?: string; // ISO timestamp
  sourceMessageIds?: string[];
}

export type SlotMap<Keys extends string> = Record<Keys, Slot>;

// ── Factory ─────────────────────────────────────────────────────────────────

export function createSlot<T = undefined>(overrides?: Partial<Slot<T>>): Slot<T> {
  return {
    status: "empty",
    source: "unknown",
    confidence: 0,
    ...overrides,
  };
}

export function createSlotMap<Keys extends string>(
  keys: Keys[],
  defaults?: Partial<Slot>,
): SlotMap<Keys> {
  return Object.fromEntries(
    keys.map((k) => [k, createSlot(defaults)]),
  ) as SlotMap<Keys>;
}

// ── Status transitions ──────────────────────────────────────────────────────

export function setSlotValue<T>(
  slots: SlotMap<string>,
  key: string,
  value: T,
  source: SlotSource = "client",
  confidence = 1,
): SlotMap<string> {
  const prev = (slots[key] ?? createSlot()) as Slot<T>;
  return {
    ...slots,
    [key]: {
      ...prev,
      value,
      status: "confirmed",
      source,
      confidence,
      updatedAt: new Date().toISOString(),
    },
  };
}

export function setSlotCandidate<T>(
  slots: SlotMap<string>,
  key: string,
  value: T,
  source: SlotSource = "inferred",
  confidence = 0.5,
): SlotMap<string> {
  const prev = (slots[key] ?? createSlot()) as Slot<T>;
  if (prev.status === "confirmed") return slots;
  return {
    ...slots,
    [key]: {
      ...prev,
      value,
      status: "candidate",
      source,
      confidence,
      updatedAt: new Date().toISOString(),
    },
  };
}

export function confirmSlot(
  slots: SlotMap<string>,
  key: string,
  source: SlotSource = "client",
): SlotMap<string> {
  const prev = slots[key] ?? createSlot();
  return {
    ...slots,
    [key]: {
      ...prev,
      status: "confirmed",
      source,
      confidence: 1,
      updatedAt: new Date().toISOString(),
    },
  };
}

export function declineSlot(
  slots: SlotMap<string>,
  key: string,
): SlotMap<string> {
  const prev = slots[key] ?? createSlot();
  return {
    ...slots,
    [key]: {
      ...prev,
      status: "declined",
      confidence: 0,
      updatedAt: new Date().toISOString(),
    },
  };
}

export function markNotApplicable(
  slots: SlotMap<string>,
  key: string,
): SlotMap<string> {
  const prev = slots[key] ?? createSlot();
  return {
    ...slots,
    [key]: {
      ...prev,
      status: "not_applicable",
      updatedAt: new Date().toISOString(),
    },
  };
}

// ── Queries ─────────────────────────────────────────────────────────────────

export function getSlot<Keys extends string>(slots: SlotMap<Keys>, key: Keys): Slot | undefined {
  return slots[key];
}

export function isSlotConfirmed<Keys extends string>(slots: SlotMap<Keys>, key: Keys): boolean {
  return slots[key]?.status === "confirmed";
}

export function isSlotEmpty<Keys extends string>(slots: SlotMap<Keys>, key: Keys): boolean {
  return slots[key]?.status === "empty" || slots[key] === undefined;
}

export function getSlotCompleteness<Keys extends string>(slots: SlotMap<Keys>): {
  confirmed: number;
  total: number;
  emptyKeys: Keys[];
  candidateKeys: Keys[];
} {
  const keys = Object.keys(slots) as Keys[];
  const confirmed = keys.filter((k) => slots[k]?.status === "confirmed");
  const empty = keys.filter((k) => isSlotEmpty(slots, k));
  const candidates = keys.filter((k) => slots[k]?.status === "candidate");
  return {
    confirmed: confirmed.length,
    total: keys.length,
    emptyKeys: empty,
    candidateKeys: candidates,
  };
}

/**
 * Returns the first slot that is empty or needs clarification,
 * or undefined if all slots are resolved.
 */
export function getNextUnresolvedSlot<Keys extends string>(
  slots: SlotMap<Keys>,
  requiredKeys?: Keys[],
): Keys | undefined {
  const keys = requiredKeys ?? (Object.keys(slots) as Keys[]);
  for (const key of keys) {
    const slot = slots[key];
    if (!slot || slot.status === "empty" || slot.status === "needs_clarification") {
      return key;
    }
  }
  return undefined;
}
