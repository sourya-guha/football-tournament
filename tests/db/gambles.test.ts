import { randomBytes } from "node:crypto";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { sealGamble, type SealedGamble } from "@/lib/gamble/crypto";
import { loadTournament } from "@/lib/server/data";
import { myGamble, openWithCode, saveGamble, unopenedGambles } from "@/lib/server/gambles";
import { setWalkover, startMatch, startSecondHalf, undoMatch } from "@/lib/server/matches";
import type { AppUser } from "@/lib/server/roles";
import { pg, resetDb, sql } from "../helpers/db";
import { createLineups, createSquads, createUser, getMatch, playMatch } from "../helpers/factories";

const CODE = "K7QM-3XRA";
let sealed: SealedGamble; // Inter Mommy (4) to win match 1. Sealing is slow on purpose, so do it once.
let organizer: AppUser, captain: AppUser, rival: AppUser;

/** Right sizes, but no code opens it. */
const fake = () => ({
  ciphertext: randomBytes(41).toString("base64"), salt: randomBytes(16).toString("base64"),
  iv: randomBytes(12).toString("base64"), commitment: randomBytes(32).toString("base64"),
});
const at = async (matchId: number) => ({ matchId, expectedVersion: (await getMatch(matchId)).version });
const open = (user: AppUser, code = CODE) => openWithCode(user, { matchId: 1, teamId: 4, code });

beforeAll(async () => { sealed = await sealGamble({ matchId: 1, teamId: 4, pick: "win", code: CODE }); });
beforeEach(async () => {
  await resetDb();
  organizer = await createUser("organizer");
  captain = await createUser("captain", 4);
  rival = await createUser("captain", 5);
  await createSquads();
});

describe("saving", () => {
  it("can be changed, also to another match, until kickoff", async () => {
    expect(await myGamble(captain)).toEqual({ ok: true, data: null });
    expect(await saveGamble(captain, { matchId: 3, ...fake() })).toMatchObject({ ok: true, data: { matchId: 3, locked: false } });
    expect(await saveGamble(captain, { matchId: 1, ...sealed })).toMatchObject({ ok: true, data: { matchId: 1 } });
    expect(await sql("select match_id from public.gambles")).toEqual([{ match_id: 1 }]);
    await playMatch(1, "first_half", organizer);
    expect(await saveGamble(captain, { matchId: 1, ...fake() })).toMatchObject({ code: "gamble_locked" });
    expect(await saveGamble(captain, { matchId: 3, ...fake() })).toMatchObject({ code: "gamble_used" });
    expect(await myGamble(captain)).toMatchObject({ ok: true, data: { matchId: 1, locked: true, openedPick: null } });
    expect(await myGamble(rival)).toEqual({ ok: true, data: null });
  });

  it("only takes sealed gambles on the captain's own matches", async () => {
    expect(await saveGamble(captain, { matchId: 2, ...fake() })).toMatchObject({ code: "team_not_in_match" });
    expect(await saveGamble(captain, { matchId: 10, ...fake() })).toMatchObject({ code: "invalid_input" });
    expect(await saveGamble(captain, { matchId: 1, ...fake(), ciphertext: Buffer.from("win").toString("base64") })).toMatchObject({ code: "invalid_input" });
    expect(await saveGamble(captain, { matchId: 1, ...fake(), code: CODE } as never)).toMatchObject({ code: "invalid_input" });
    expect(await saveGamble({ ...captain, teamId: 5 }, { matchId: 1, ...fake() })).toMatchObject({ code: "not_allowed" });
  });

  it("two saves at once leave one gamble", async () => {
    const results = await Promise.all([1, 3, 6].map((matchId) => saveGamble(captain, { matchId, ...fake() })));
    expect(results.every((r) => r.ok)).toBe(true);
    expect(await sql("select 1 from public.gambles")).toHaveLength(1);
  });

  it("waits for a Start Match in progress, then is refused", async () => {
    await createLineups(1);
    const starting = await pg().connect();
    try {
      await starting.query("begin");
      await starting.query("select public.start_match(1::smallint, 0, $1)", [organizer.id]);
      const save = saveGamble(captain, { matchId: 1, ...fake() });
      const early = await Promise.race([save, new Promise((r) => setTimeout(r, 400, "waiting"))]);
      expect(early).toBe("waiting");
      await starting.query("commit");
      expect(await save).toMatchObject({ code: "gamble_locked" });
    } finally {
      starting.release();
    }
  });

  it("racing Start Match never leaves an unlocked or late gamble", async () => {
    await createLineups(1);
    for (let i = 0; i < 6; i++) {
      const [start, save] = await Promise.all([
        startMatch(organizer, await at(1)), saveGamble(captain, { matchId: 1, ...fake() })]);
      expect(start.ok).toBe(true);
      const rows = await sql<{ locked: boolean }>("select locked_at is not null as locked from public.gambles");
      if (save.ok) expect(rows).toEqual([{ locked: true }]);
      else {
        expect(save.code).toBe("gamble_locked");
        expect(rows).toEqual([]);
      }
      await undoMatch(organizer, await at(1));
      await sql("delete from public.gambles");
    }
  });
});

describe("opening", () => {
  it("works only at half time, once, with the right code", async () => {
    await saveGamble(captain, { matchId: 1, ...sealed });
    expect(await open(captain)).toMatchObject({ code: "match_not_half_time" });
    await playMatch(1, "first_half", organizer);
    expect(await open(organizer)).toMatchObject({ code: "match_not_half_time" });
    expect(await unopenedGambles(organizer, { matchId: 1 })).toMatchObject({ code: "match_not_half_time" });
    await sql("select public.end_first_half(1::smallint, 1, $1)", [organizer.id]);

    expect(await unopenedGambles(organizer, { matchId: 1 })).toEqual({ ok: true, data: [4] });
    expect(await open(rival)).toMatchObject({ code: "not_allowed" });
    expect(await open(organizer, "nope")).toMatchObject({ code: "wrong_code" });
    expect(await sql("select 1 from public.gamble_attempts")).toHaveLength(0);
    expect(await open(organizer, "AAAA-AAAA")).toMatchObject({ code: "wrong_code" });
    expect(await sql("select 1 from public.gamble_attempts")).toHaveLength(1);
    expect(await openWithCode(rival, { matchId: 1, teamId: 5, code: CODE })).toMatchObject({ code: "gamble_not_found" });

    expect(await open(organizer, " k7qm 3xra ")).toMatchObject({ ok: true, data: { matchId: 1, teamId: 4, pick: "win" } });
    expect(await open(captain)).toMatchObject({ code: "gamble_already_open" });
    expect(await unopenedGambles(organizer, { matchId: 1 })).toEqual({ ok: true, data: [] });
    expect(await myGamble(captain)).toMatchObject({ ok: true, data: { openedPick: "win" } });
    expect((await loadTournament()).openedGambles).toMatchObject([{ matchId: 1, teamId: 4, pick: "win" }]);
  });

  it("closes when the second half starts and reopens if that is undone", async () => {
    await saveGamble(captain, { matchId: 1, ...sealed });
    await playMatch(1, "half_time", organizer);
    await startSecondHalf(organizer, await at(1));
    expect(await open(captain)).toMatchObject({ code: "match_not_half_time" });
    expect((await loadTournament()).gambles).toEqual([{ matchId: 1, teamId: 4, openedPick: null }]);
    await undoMatch(organizer, await at(1));
    expect(await open(captain)).toMatchObject({ ok: true });
  });

  it("allows 10 wrong codes per 10 minutes, even in parallel", async () => {
    await saveGamble(captain, { matchId: 1, ...sealed });
    await playMatch(1, "half_time", organizer);
    await sql(`insert into public.gamble_attempts (gamble_id, attempted_at)
      select id, now() - case when n > 8 then interval '11 minutes' else interval '1 minute' end from public.gambles, generate_series(1, 12) n`);
    const codes = (await Promise.all(["AAAA-AAAA", "BBBB-BBBB", "CCCC-CCCC", "DDDD-DDDD"].map((c) => open(organizer, c)))).map((r) => (r.ok ? "ok" : r.code));
    expect(codes.sort()).toEqual(["too_many_attempts", "too_many_attempts", "wrong_code", "wrong_code"]);
    expect(await open(captain)).toMatchObject({ code: "too_many_attempts" }); // the right code waits too
    await sql("update public.gamble_attempts set attempted_at = now() - interval '11 minutes'");
    expect(await open(captain)).toMatchObject({ ok: true });
  });
});

describe("secrecy", () => {
  it("keeps the code, the pick and the gamble's existence out of everything before opening", async () => {
    const logged: unknown[] = [];
    const spies = (["log", "error", "warn", "info"] as const).map((k) => vi.spyOn(console, k).mockImplementation((...a) => { logged.push(...a); }));
    await saveGamble(captain, { matchId: 1, ...sealed });
    expect(await sql("select 1 from public.audit_log")).toEqual([]);
    await playMatch(1, "half_time", organizer);
    await open(organizer, "ZZZZ-ZZZZ");

    const [gamble] = await sql<{ opened_pick: null }>("select * from public.gambles");
    expect(gamble?.opened_pick).toBeNull();
    const everything = async () => JSON.stringify([
      await sql("select * from public.gambles"), await sql("select * from public.gamble_attempts"), await sql("select * from public.audit_log"), logged]);
    const before = await everything();
    for (const secret of [CODE, CODE.replace("-", ""), "ZZZZ", '"win"', '"loss"']) expect(before).not.toContain(secret);
    expect(JSON.stringify(await sql("select * from public.audit_log"))).not.toMatch(/gamble/i);
    const data = await loadTournament();
    expect([data.gambles, data.openedGambles]).toEqual([[], []]);

    await open(captain);
    expect(await everything()).not.toContain(CODE.replace("-", ""));
    expect(await sql("select after from public.audit_log where action = 'open_gamble'")).toEqual([{ after: { team_id: 4, pick: "win" } }]);
    spies.forEach((s) => s.mockRestore());
  });
});

describe("undo, walkover and the last group match", () => {
  it("undoing the start does not unlock a gamble", async () => {
    await saveGamble(captain, { matchId: 1, ...sealed });
    await playMatch(1, "first_half", organizer);
    await undoMatch(organizer, await at(1));
    expect(await saveGamble(captain, { matchId: 1, ...fake() })).toMatchObject({ code: "gamble_used" });
  });

  it("a walkover cancels the gamble, and undoing it brings it back", async () => {
    await saveGamble(captain, { matchId: 1, ...sealed });
    await playMatch(1, "first_half", organizer);
    await setWalkover(organizer, { ...(await at(1)), winnerTeamId: 5 });
    expect(await myGamble(captain)).toEqual({ ok: true, data: null });
    expect((await loadTournament()).gambles).toEqual([{ matchId: 1, teamId: 4, openedPick: null }]);
    await undoMatch(organizer, await at(1));
    expect(await myGamble(captain)).toMatchObject({ ok: true, data: { matchId: 1, locked: true } });

    await setWalkover(organizer, { ...(await at(1)), winnerTeamId: 5 });
    expect(await saveGamble(captain, { matchId: 3, ...fake() })).toMatchObject({ ok: true });
    await undoMatch(organizer, await at(1));
    expect(await myGamble(captain)).toMatchObject({ ok: true, data: { matchId: 3 } }); // the newer one stands
  });

  it("warns before a team's last group match if it has not gambled", async () => {
    await playMatch(1, "finished", organizer);
    await playMatch(3, "finished", organizer);
    await createLineups(6);
    expect(await startMatch(organizer, await at(6))).toMatchObject({ code: "gamble_missing", teamIds: [4] });
    expect((await getMatch(6)).status).toBe("scheduled");
    await saveGamble(captain, { matchId: 6, ...fake() });
    expect(await startMatch(organizer, await at(6))).toMatchObject({ ok: true });
    await undoMatch(organizer, await at(6));
    await sql("delete from public.gambles");
    expect(await startMatch(organizer, { ...(await at(6)), acceptMissingGamble: true })).toMatchObject({ ok: true });
  });
});
