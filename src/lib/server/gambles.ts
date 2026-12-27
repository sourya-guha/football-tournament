import "server-only";
import { z } from "zod";
import { gambleKey, openGamble, sealGamble, type SealedGamble } from "@/lib/gamble/crypto";
import type { MatchStatus, Pick } from "@/lib/types";
import { db, rpc } from "./db";
import { attempt, type ServerResult } from "./errors";
import { assertRole, type AppUser } from "./roles";

type User = AppUser | null;

/** What a captain may see about their own gamble. */
export interface MyGamble {
  matchId: number;
  /** Null for a captain who took over the team and did not place it. */
  pick: Pick | null;
}

interface GambleRow extends SealedGamble {
  id: string; match_id: number; team_id: number; opened_at: string | null; opened_pick: Pick | null; placed_by: string | null;
}
const COLUMNS = "id, match_id, team_id, opened_at, opened_pick, placed_by, ciphertext, salt, iv";
const unseal = (g: GambleRow) => openGamble({ matchId: g.match_id, teamId: g.team_id, key: gambleKey() }, g);
const toMine = (g: GambleRow, user: AppUser): MyGamble => ({
  matchId: g.match_id, pick: g.opened_pick ?? (g.placed_by === user.id ? unseal(g) : null),
});

const saveInput = z.strictObject({ matchId: z.int().min(1).max(9), pick: z.enum(["win", "loss"]) });

/** Seals or replaces the captain's gamble, until kickoff. Never log the input. */
export const saveGamble = (user: User, input: z.input<typeof saveInput>): Promise<ServerResult<MyGamble>> =>
  attempt(async () => {
    assertRole(user, "captain");
    const { matchId, pick } = saveInput.parse(input);
    const sealed = sealGamble({ matchId, teamId: user.teamId!, key: gambleKey() }, pick);
    return toMine(await rpc<GambleRow>("save_gamble", {
      p_match: matchId, p_team: user.teamId, p_actor: user.id,
      p_ciphertext: sealed.ciphertext, p_salt: sealed.salt, p_iv: sealed.iv, p_commitment: null,
    }), user);
  });

/** Null when nothing is placed, or when a walkover cancelled it and the captain may place another. */
export const myGamble = (user: User): Promise<ServerResult<MyGamble | null>> =>
  attempt(async () => {
    assertRole(user, "captain");
    const { data, error } = await db().from("gambles").select(COLUMNS).eq("team_id", user.teamId).is("voided_at", null).maybeSingle();
    if (error) throw new Error(`Could not load gamble: ${error.message}`);
    return data ? toMine(data as GambleRow, user) : null;
  });

export interface StoredGamble {
  id: string; match_id: number; team_id: number;
  locked_at: string | null; opened_at: string | null; opened_pick: Pick | null; voided_at: string | null;
}
const FIRST_HALF_OVER: ReadonlySet<MatchStatus> = new Set(["half_time", "second_half", "penalties", "finished"]);

/**
 * Opens every gamble whose first half is over, and returns the gambles as they are then. Whoever loads the tournament
 * calls this, so it needs no timer, and a half time that was recorded offline or an attempt that failed is caught up.
 */
export async function openDueGambles<T extends StoredGamble>(gambles: T[], statusOf: (matchId: number) => MatchStatus | undefined): Promise<T[]> {
  const isDue = (g: T) => {
    const status = statusOf(g.match_id);
    return g.locked_at !== null && !g.opened_at && !g.voided_at && status !== undefined && FIRST_HALF_OVER.has(status);
  };
  if (!gambles.some(isDue)) return gambles;
  return Promise.all(gambles.map(async (g) => (isDue(g) ? { ...g, ...(await openDue(g.id)) } : g)));
}

async function openDue(id: string): Promise<{ opened_at?: string; opened_pick?: Pick }> {
  try {
    const { data, error } = await db().from("gambles").select(COLUMNS).eq("id", id).single();
    if (error) throw new Error(error.message);
    const pick = unseal(data as GambleRow);
    if (!pick) throw new Error("the key does not fit");
    const row = await rpc<GambleRow>("open_due_gamble", { p_gamble: id, p_pick: pick });
    return { opened_at: row.opened_at!, opened_pick: row.opened_pick! };
  } catch (e) {
    // The page must still load. The next one tries again.
    console.error(`A gamble could not be opened: ${e instanceof Error ? e.message : "unknown reason"}`);
    return {};
  }
}
