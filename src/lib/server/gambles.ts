import "server-only";
import { z } from "zod";
import { normaliseCode, openGamble, type SealedGamble } from "@/lib/gamble/crypto";
import type { OpenedGamble, Pick } from "@/lib/types";
import { db, rpc } from "./db";
import { AppError, attempt, type ServerResult } from "./errors";
import { matchId, teamId } from "./inputs";
import { assertRole, type AppUser } from "./roles";

type User = AppUser | null;

/** What a captain may see about their own gamble. The pick stays unknown until it is opened. */
export interface MyGamble {
  matchId: number;
  savedAt: string;
  locked: boolean;
  openedPick: Pick | null;
  /** The captain's own envelope, so their phone can match it to its saved code and show their choice. */
  sealed: SealedGamble;
}

interface GambleRow {
  id: string; match_id: number; team_id: number; created_at: string;
  locked_at: string | null; opened_at: string | null; opened_pick: Pick | null;
  ciphertext: string; salt: string; iv: string; commitment: string;
}
const toMine = (g: GambleRow): MyGamble => ({
  matchId: g.match_id, savedAt: new Date(g.created_at).toISOString(), locked: g.locked_at !== null, openedPick: g.opened_pick,
  sealed: { ciphertext: g.ciphertext, salt: g.salt, iv: g.iv, commitment: g.commitment },
});

const base64 = (bytes: number) =>
  z.string().regex(/^[A-Za-z0-9+/]+={0,2}$/).refine((s) => Buffer.from(s, "base64").length === bytes);
// Exact sizes, so nothing about the pick can hide in the length. strictObject refuses a stray code or pick.
const saveInput = z.strictObject({
  matchId: z.int().min(1).max(9),
  ciphertext: base64(41), // 1 byte pick, 24 nonce, 16 tag
  salt: base64(16),
  iv: base64(12),
  commitment: base64(32),
});

/** Seals or replaces the captain's gamble. The browser sends the output of sealGamble and never the code. */
export const saveGamble = (user: User, input: z.input<typeof saveInput>): Promise<ServerResult<MyGamble>> =>
  attempt(async () => {
    assertRole(user, "captain");
    const i = saveInput.parse(input);
    return toMine(await rpc<GambleRow>("save_gamble", {
      p_match: i.matchId, p_team: user.teamId, p_actor: user.id,
      p_ciphertext: i.ciphertext, p_salt: i.salt, p_iv: i.iv, p_commitment: i.commitment,
    }));
  });

/** Null when nothing is placed, or when a walkover cancelled it and the captain may place another. */
export const myGamble = (user: User): Promise<ServerResult<MyGamble | null>> =>
  attempt(async () => {
    assertRole(user, "captain");
    const { data, error } = await db().from("gambles")
      .select("id, match_id, team_id, created_at, locked_at, opened_at, opened_pick, ciphertext, salt, iv, commitment")
      .eq("team_id", user.teamId).is("voided_at", null).maybeSingle();
    if (error) throw new Error(`Could not load gamble: ${error.message}`);
    return data ? toMine(data as GambleRow) : null;
  });

async function requireHalfTime(id: number) {
  const { data, error } = await db().from("matches").select("status").eq("id", id).maybeSingle();
  if (error) throw new Error(`Could not load match: ${error.message}`);
  // Checked before looking for a gamble, so the answer never hints that one exists.
  if (data?.status !== "half_time") throw new AppError("match_not_half_time");
}

const openInput = z.object({ matchId: z.int().min(1).max(9), teamId, code: z.string().max(40) });

/**
 * Opens a gamble at half time, for its captain or an organizer. The code is used here and then forgotten:
 * never log it, store it, or put it in an error.
 */
export const openWithCode = (user: User, input: z.input<typeof openInput>): Promise<ServerResult<OpenedGamble>> =>
  attempt(async () => {
    assertRole(user, "captain", "organizer");
    const i = openInput.parse(input);
    if (user.role === "captain" && user.teamId !== i.teamId) throw new AppError("not_allowed");
    await requireHalfTime(i.matchId);
    const { data: gamble, error } = await db().from("gambles").select("id, ciphertext, salt, iv, commitment, locked_at")
      .eq("match_id", i.matchId).eq("team_id", i.teamId).is("voided_at", null).maybeSingle();
    if (error) throw new Error(`Could not load gamble: ${error.message}`);
    if (!gamble) throw new AppError("gamble_not_found");
    if (!normaliseCode(i.code)) throw new AppError("wrong_code"); // a typo, not a guess
    await rpc("record_gamble_attempt", { p_gamble: gamble.id, p_actor: user.id });
    const pick = await openGamble({ matchId: i.matchId, teamId: i.teamId, code: i.code, sealed: gamble });
    if (!pick) throw new AppError("wrong_code");
    const row = await rpc<GambleRow>("open_gamble", { p_gamble: gamble.id, p_actor: user.id, p_pick: pick });
    return { matchId: row.match_id, teamId: row.team_id, pick, openedAt: new Date(row.opened_at!).toISOString() };
  });

const unopenedInput = z.object({ matchId });
/** Teams that lose a point if the second half starts now. Answers only at half time. */
export const unopenedGambles = (user: User, input: z.input<typeof unopenedInput>): Promise<ServerResult<number[]>> =>
  attempt(async () => {
    assertRole(user, "organizer");
    const i = unopenedInput.parse(input);
    await requireHalfTime(i.matchId);
    const { data, error } = await db().from("gambles").select("team_id")
      .eq("match_id", i.matchId).is("voided_at", null).is("opened_at", null).not("locked_at", "is", null).order("team_id");
    if (error) throw new Error(`Could not load gambles: ${error.message}`);
    return data.map((g) => g.team_id as number);
  });
