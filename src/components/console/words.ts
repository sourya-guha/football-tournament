import { EVENT_LABELS } from "@/components/ui/labels";
import type { QueueItem } from "@/lib/offline/queue";
import type { MatchStage } from "@/lib/tournament";
import type { EventType, MatchEvent, Player } from "@/lib/types";
import type { EventFields } from "./merge";

export const PHASES: Record<MatchStage, string> = {
  scheduled: "Not started",
  first_half: "First half",
  half_time: "Half time",
  second_half: "Second half",
  golden_wait: "Level at full time",
  golden: "Golden Period",
  penalties: "Penalties",
  finished: "Full time",
};

export const playerText = (p: Pick<Player, "jerseyNo" | "name"> | null) => (p ? `#${p.jerseyNo} ${p.name}` : "Unknown player");

/** "Goal, #9 Rahul, assist #7 Sam". */
export function eventText(
  e: Pick<MatchEvent, "type" | "playerId" | "relatedPlayerId">,
  player: (id: string | null) => Player | null,
): string {
  const label = EVENT_LABELS[e.type];
  if (e.type === "sub" && e.playerId === e.relatedPlayerId) return `Back on after a red card, ${playerText(player(e.playerId))}`;
  if (e.type === "sub") return `${label}, ${playerText(player(e.playerId))} off, ${playerText(player(e.relatedPlayerId))} on`;
  if (e.playerId === null) return label;
  return `${label}, ${playerText(player(e.playerId))}${e.relatedPlayerId ? `, assist ${playerText(player(e.relatedPlayerId))}` : ""}`;
}

/** What a queued change was, for the list of refused ones. */
export function itemText(item: QueueItem, player: (id: string | null) => Player | null, eventById: (id: string) => MatchEvent | undefined): string {
  const payload = item.payload as Partial<EventFields> & { eventId?: string; seconds?: number };
  const event = payload.type
    ? { type: payload.type as EventType, playerId: payload.playerId ?? null, relatedPlayerId: payload.relatedPlayerId ?? null }
    : eventById(payload.eventId ?? "");
  const what = event ? eventText(event, player) : "an event";
  switch (item.kind) {
    case "record_event": return what;
    case "edit_event": return `Edit to: ${what}`;
    case "void_event": return `Undo of: ${what}`;
    case "restore_event": return `Restoring: ${what}`;
    case "end_first_half": return "Half time";
    case "start_second_half": return "Start of the second half";
    case "end_second_half": return "Full time";
    case "start_golden": return "Start of the Golden Period";
    case "end_golden": return "End of the Golden Period";
    case "finish_shootout": return "End of penalties";
    case "set_stoppage": return `Stoppage of ${Math.round((payload.seconds ?? 0) / 60)} min`;
  }
}
