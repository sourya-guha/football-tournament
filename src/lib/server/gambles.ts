import "server-only";
import { z } from "zod";
import { gambleKey, openGamble, sealGamble, type SealedGamble } from "@/lib/gamble/crypto";
import type { MatchStatus, Pick } from "@/lib/types";
import { db, rpc } from "./db";
import { AppError, attempt, type ServerResult } from "./errors";
import { matchId } from "./inputs";
import { assertRole, type AppUser } from "./roles";

type User = AppUser | null;

/** What a captain may see about their own gamble. */
export interface MyGamble {
  matchId: number;
  /** Null for a captain who did not place it, and while it is sealed for one whose password an admin set. */
  pick: Pick | null;
  /** False once any of the team's group matches has kicked off. */
  canChange: boolean;
}

interface GambleRow extends SealedGamble {
  id: string; match_id: number; team_id: number; opened_at: string | null; opened_pick: Pick | null; placed_by: string | null; locked_at: string | null;
}
const COLUMNS = "id, match_id, team_id, opened_at, opened_pick, placed_by, ciphertext, salt, iv, locked_at";
const unseal = (g: GambleRow) => openGamble({ matchId: g.match_id, teamId: g.team_id, key: gambleKey() }, g);

async function toMine(g: GambleRow, user: AppUser, justPlaced = false): Promise<MyGamble> {
  const [started, account] = await Promise.all([
    db().from("matches").select("id").eq("stage", "group").or(`home_team_id.eq.${g.team_id},away_team_id.eq.${g.team_id}`).not("h1_started_at", "is", null).limit(1),
    db().from("profiles").select("password_by_admin_at").eq("user_id", user.id).single(),
  ]);
  const error = started.error ?? account.error;
  if (error) throw new Error(`Could not load gamble: ${error.message}`);
  // Whoever set the password could log in and look. Right after sealing, the captain has just typed it in.
  const mayLook = g.placed_by === user.id && (justPlaced || !account.data!.password_by_admin_at);
  return { matchId: g.match_id, pick: g.opened_pick ?? (mayLook ? unseal(g) : null), canChange: !g.locked_at && started.data!.length === 0 };
}

const saveInput = z.strictObject({ matchId: z.int().min(1).max(9), pick: z.enum(["win", "loss"]) });

/** Seals or replaces the captain's gamble, until kickoff. Never log the input. */
export const saveGamble = (user: User, input: z.input<typeof saveInput>): Promise<ServerResult<MyGamble>> =>
  attempt(async () => {
    assertRole(user, "captain");
    const { matchId: id, pick } = saveInput.parse(input);
    const sealed = sealGamble({ matchId: id, teamId: user.teamId!, key: gambleKey() }, pick);
    return toMine(await rpc<GambleRow>("save_gamble", {
      p_match: id, p_team: user.teamId, p_actor: user.id,
      p_ciphertext: sealed.ciphertext, p_salt: sealed.salt, p_iv: sealed.iv, p_commitment: null,
    }), user, true);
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
const LEFT_OVER: ReadonlySet<MatchStatus> = new Set(["second_half", "penalties", "finished"]);

/**
 * Opens gambles that nobody opened at half time, and returns the gambles as they are then. Whoever loads the tournament
 * calls this, so it needs no timer, and a second half that was recorded offline or an attempt that failed is caught up.
 */
export async function openDueGambles<T extends StoredGamble>(gambles: T[], statusOf: (matchId: number) => MatchStatus | undefined): Promise<T[]> {
  const isDue = (g: T) => {
    const status = statusOf(g.match_id);
    return g.locked_at !== null && !g.opened_at && !g.voided_at && status !== undefined && LEFT_OVER.has(status);
  };
  if (!gambles.some(isDue)) return gambles;
  return Promise.all(gambles.map(async (g) => {
    if (!isDue(g)) return g;
    try {
      const row = await openOne(g.id, null);
      return { ...g, opened_at: row.opened_at, opened_pick: row.opened_pick };
    } catch (e) {
      // The page must still load. The next one tries again.
      console.error(`A gamble could not be opened: ${e instanceof Error ? e.message : "unknown reason"}`);
      return g;
    }
  }));
}

async function openOne(id: string, actor: string | null): Promise<GambleRow> {
  const { data, error } = await db().from("gambles").select(COLUMNS).eq("id", id).single();
  if (error) throw new Error(error.message);
  const pick = unseal(data as GambleRow);
  if (!pick) throw new Error("the key does not fit");
  return rpc<GambleRow>("open_due_gamble", { p_gamble: id, p_pick: pick, p_actor: actor });
}

const openInput = z.object({ matchId });
/** The admin's button at half time. Opens every gamble on the match. */
export const openGambles = (user: User, input: z.input<typeof openInput>): Promise<ServerResult> =>
  attempt(async () => {
    assertRole(user, "admin");
    const i = openInput.parse(input);
    const { data: match, error: noMatch } = await db().from("matches").select("status").eq("id", i.matchId).maybeSingle();
    if (noMatch) throw new Error(`Could not load match: ${noMatch.message}`);
    // Checked before looking for gambles, so the answer never hints that there are any.
    if (match?.status !== "half_time") throw new AppError("match_not_half_time");
    const { data, error } = await db().from("gambles").select("id").eq("match_id", i.matchId).is("voided_at", null).is("opened_at", null);
    if (error) throw new Error(`Could not load gambles: ${error.message}`);
    await Promise.all(data.map((g) => openOne(g.id, user.id)));
    return undefined;
  });
