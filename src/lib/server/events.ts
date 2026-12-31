import "server-only";
import { z } from "zod";
import type { EventType, MatchEvent } from "@/lib/types";
import { toEvent } from "./data";
import { rpc } from "./db";
import { attempt, type ServerResult } from "./errors";
import { instant, matchId, teamId, uuid } from "./inputs";
import { assertRole, type AppUser } from "./roles";

const TYPES = [
  "goal", "penalty_goal", "penalty_miss", "own_goal", "shot", "shot_on_target", "save", "foul", "yellow", "red",
  "corner", "offside", "sub", "keeper", "possession", "shootout_scored", "shootout_missed",
] as const satisfies readonly EventType[];

const details = z.object({
  id: uuid,
  teamId,
  type: z.enum(TYPES),
  playerId: uuid.nullable().default(null),
  relatedPlayerId: uuid.nullable().default(null),
  half: z.union([z.literal(1), z.literal(2)]),
  clockMs: z.int().min(0).max(14_400_000),
});
const recordInput = details.extend({ matchId, occurredAt: instant });
/** A repeated `requestId` returns the event as it is now and changes nothing. */
const requestId = uuid.optional();
const editInput = details.extend({ requestId });
const idInput = z.object({ id: uuid, requestId });

function eventAction<S extends z.ZodType>(name: string, schema: S, args: (input: z.output<S>) => Record<string, unknown>) {
  return (user: AppUser | null, input: z.input<S>): Promise<ServerResult<MatchEvent>> =>
    attempt(async () => {
      assertRole(user, "admin");
      return toEvent(await rpc(name, { ...args(schema.parse(input)), p_actor: user.id }));
    });
}

const detailArgs = (i: z.output<typeof details>) => ({
  p_id: i.id, p_team: i.teamId, p_type: i.type, p_player: i.playerId, p_related: i.relatedPlayerId, p_half: i.half, p_clock_ms: i.clockMs,
});

/** The console makes `id`, so sending the same event again returns the stored one. */
export const recordEvent = eventAction("record_event", recordInput, (i) => ({
  ...detailArgs(i), p_match: i.matchId, p_occurred_at: i.occurredAt,
}));
/** Replaces every field shown in `details`; send the unchanged ones too. */
export const editEvent = eventAction("edit_event", editInput, (i) => ({ ...detailArgs(i), p_request_id: i.requestId ?? null }));
export const voidEvent = eventAction("void_event", idInput, (i) => ({ p_id: i.id, p_request_id: i.requestId ?? null }));
export const restoreEvent = eventAction("restore_event", idInput, (i) => ({ p_id: i.id, p_request_id: i.requestId ?? null }));
