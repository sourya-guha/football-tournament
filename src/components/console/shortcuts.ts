import type { EventType } from "@/lib/types";

export interface PadEvent {
  type: EventType;
  key: string;
  label: string;
  /** Cards, substitutions and a new goalkeeper mean nothing without a name. */
  needsPlayer?: boolean;
}

/** In the order they appear on the pad, four to a row. A change of goalkeeper has its button beside each bench instead. */
export const PAD_EVENTS: PadEvent[] = [
  { type: "goal", key: "G", label: "Goal" },
  { type: "penalty_goal", key: "P", label: "Penalty scored" },
  { type: "penalty_miss", key: "M", label: "Penalty missed" },
  { type: "own_goal", key: "W", label: "Own goal" },
  { type: "shot_on_target", key: "T", label: "Shot on target" },
  { type: "shot", key: "S", label: "Shot off target" },
  { type: "save", key: "V", label: "Save" },
  { type: "corner", key: "C", label: "Corner" },
  { type: "foul", key: "F", label: "Foul" },
  { type: "yellow", key: "Y", label: "Yellow card", needsPlayer: true },
  { type: "red", key: "R", label: "Red card", needsPlayer: true },
  { type: "offside", key: "O", label: "Offside" },
  { type: "sub", key: "X", label: "Substitution", needsPlayer: true },
  { type: "keeper", key: "K", label: "Change goalkeeper", needsPlayer: true },
];
export const needsPlayer = (type: EventType) => PAD_EVENTS.some((e) => e.type === type && e.needsPlayer);

/** Home players take the first six, away players the last six. In a prompt they count through the choices. */
export const PLAYER_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "-", "="];
export const AWAY_KEY_OFFSET = 6;
export const TEAM_KEYS = { home: "Q", away: "E" } as const;
export const POSSESSION_KEY = "B";

export type Shortcut =
  | { kind: "event"; type: EventType }
  | { kind: "player"; index: number }
  | { kind: "team"; side: "home" | "away" }
  | { kind: "possession" }
  | { kind: "undo" }
  | { kind: "cancel" };

type KeyInfo = Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey" | "repeat" | "target">;

export function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return target.closest("input, textarea, select, [contenteditable]:not([contenteditable='false'])") !== null;
}

/** What a key press means, or null. Always null while typing in a field. */
export function readShortcut(e: KeyInfo): Shortcut | null {
  if (e.repeat || e.altKey || isTyping(e.target)) return null;
  const key = e.key.toUpperCase();
  if (e.ctrlKey || e.metaKey) return key === "Z" ? { kind: "undo" } : null;
  if (key === "ESCAPE") return { kind: "cancel" };
  if (key === POSSESSION_KEY) return { kind: "possession" };
  if (key === TEAM_KEYS.home) return { kind: "team", side: "home" };
  if (key === TEAM_KEYS.away) return { kind: "team", side: "away" };
  const index = PLAYER_KEYS.indexOf(key);
  if (index >= 0) return { kind: "player", index };
  const event = PAD_EVENTS.find((p) => p.key === key);
  return event ? { kind: "event", type: event.type } : null;
}
