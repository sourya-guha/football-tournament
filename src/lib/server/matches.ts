import "server-only";
import { z } from "zod";
import type { LineupEntry, Match } from "@/lib/types";
import { toLineupEntry, toMatch } from "./data";
import { rpc } from "./db";
import { attempt, type ServerResult } from "./errors";
import { instant, matchId, teamId, uuid } from "./inputs";
import { assertRole, type AppUser } from "./roles";

type User = AppUser | null;

/** Checks the role and the input, calls the database function, and returns the changed match. */
function matchAction<S extends z.ZodType>(name: string, schema: S, args: (input: z.output<S>) => Record<string, unknown>) {
  return (user: User, input: z.input<S>): Promise<ServerResult<Match>> =>
    attempt(async () => {
      assertRole(user, "admin");
      return toMatch(await rpc(name, { ...args(schema.parse(input)), p_actor: user.id }));
    });
}

const change = z.object({ matchId, expectedVersion: z.int().min(0) });
/**
 * For changes queued offline: when it happened, and the queue item's id. Repeating a `requestId` succeeds
 * without changing anything and returns the match as it is now, with its current `version`.
 */
const timedChange = change.extend({ occurredAt: instant.optional(), requestId: uuid.optional() });
const timedArgs = (i: z.output<typeof timedChange>) => ({
  p_match: i.matchId, p_expected_version: i.expectedVersion, p_occurred_at: i.occurredAt ?? null, p_request_id: i.requestId ?? null,
});

/** Fails with code `gamble_missing` and `teamIds` until called again with `acceptMissingGamble`. */
export const startMatch = matchAction("start_match", change.extend({ acceptMissingGamble: z.boolean().default(false) }), (i) => ({
  p_match: i.matchId, p_expected_version: i.expectedVersion, p_accept_missing_gamble: i.acceptMissingGamble,
}));
export const endFirstHalf = matchAction("end_first_half", timedChange, timedArgs);
export const startSecondHalf = matchAction("start_second_half", timedChange, timedArgs);
/** A level knockout waits for its Golden Period; anything else finishes. */
export const endSecondHalf = matchAction("end_second_half", timedChange, timedArgs);
export const startGolden = matchAction("start_golden", timedChange, timedArgs);
/** Still level goes to penalties. */
export const endGolden = matchAction("end_golden", timedChange, timedArgs);
export const finishShootout = matchAction("finish_shootout", timedChange, timedArgs);
export const undoMatch = matchAction("undo_match_state", change, (i) => ({ p_match: i.matchId, p_expected_version: i.expectedVersion }));
export const setWalkover = matchAction("set_walkover", change.extend({ winnerTeamId: teamId }), (i) => ({
  p_match: i.matchId, p_expected_version: i.expectedVersion, p_winner: i.winnerTeamId,
}));

// Settings below replace the old value and leave `version` alone.
export const setStoppage = matchAction(
  "set_stoppage", z.object({ matchId, half: z.union([z.literal(1), z.literal(2)]), seconds: z.int().min(0).max(3600), requestId: uuid.optional() }),
  (i) => ({ p_match: i.matchId, p_half: i.half, p_seconds: i.seconds, p_request_id: i.requestId ?? null }),
);
export const setDelay = matchAction("set_delay", z.object({ matchId, minutes: z.int().min(-120).max(600) }), (i) => ({
  p_match: i.matchId, p_minutes: i.minutes,
}));
export const setBreak = matchAction(
  "set_break", z.object({ matchId, minutes: z.int().min(0).max(300), label: z.string().trim().max(40).nullable().default(null) }),
  (i) => ({ p_match: i.matchId, p_minutes: i.minutes, p_label: i.label }),
);
export const setHalfLength = matchAction("set_half_length", z.object({ matchId, seconds: z.int().min(60).max(3600) }), (i) => ({
  p_match: i.matchId, p_seconds: i.seconds,
}));

const lineupInput = z.object({
  matchId, teamId, starters: z.array(uuid).max(6), keeperId: uuid.nullable(), bench: z.array(uuid).max(100).default([]),
});
/** Replaces the team's line-up. An unfinished one can be saved, but the match cannot start with it. */
export const setLineup = (user: User, input: z.input<typeof lineupInput>): Promise<ServerResult<LineupEntry[]>> =>
  attempt(async () => {
    assertRole(user, "admin");
    const i = lineupInput.parse(input);
    const rows = await rpc<unknown[]>("set_lineup", {
      p_match: i.matchId, p_team: i.teamId, p_starters: i.starters, p_keeper: i.keeperId, p_bench: i.bench, p_actor: user.id,
    });
    return rows.map(toLineupEntry);
  });

const tossInput = z.object({ winningOrder: z.array(teamId).min(2).max(6) });
export const recordToss = (user: User, input: z.input<typeof tossInput>): Promise<ServerResult> =>
  attempt(async () => {
    assertRole(user, "admin");
    await rpc("record_toss", { p_order: tossInput.parse(input).winningOrder, p_actor: user.id });
    return undefined;
  });

const bracketInput = z.object({ order: z.array(teamId).min(4).max(6) });
/**
 * Fills Qualifier 1 and the Eliminator. The caller must work out `order` from the standings on the server
 * and refuse while any tie is unresolved; this only checks that the group stage is over.
 */
export const confirmBracket = (user: User, input: z.input<typeof bracketInput>): Promise<ServerResult<Match[]>> =>
  attempt(async () => {
    assertRole(user, "admin");
    const rows = await rpc<unknown[]>("confirm_bracket", { p_order: bracketInput.parse(input).order, p_actor: user.id });
    return rows.map(toMatch);
  });
