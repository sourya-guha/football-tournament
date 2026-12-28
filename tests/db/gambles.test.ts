import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadConsoleState } from "@/app/console/load";
import { loadTournament } from "@/lib/server/data";
import { setPassword } from "@/lib/server/admin";
import { myGamble, openGambles, saveGamble } from "@/lib/server/gambles";
import { setWalkover, startMatch, undoMatch } from "@/lib/server/matches";
import type { AppUser } from "@/lib/server/roles";
import { gamblePoints } from "@/lib/tournament";
import { pg, resetDb, sql } from "../helpers/db";
import { createLineups, createSquads, createUser, getMatch, PASSWORD, playMatch } from "../helpers/factories";

let admin: AppUser, captain: AppUser, rival: AppUser;

const at = async (matchId: number) => ({ matchId, expectedVersion: (await getMatch(matchId)).version });
/** What Inter Mommy (4) usually does. */
const onMatch1 = { matchId: 1, pick: "win" } as const;

const opened = async () => (await loadTournament()).openedGambles.map((g) => [g.matchId, g.teamId, g.pick]);

beforeEach(async () => {
  await resetDb();
  admin = await createUser("admin");
  captain = await createUser("captain", 4);
  rival = await createUser("captain", 5);
  await createSquads();
});

describe("saving", () => {
  it("can be changed, also to another match, until the first kickoff", async () => {
    expect(await myGamble(captain)).toEqual({ ok: true, data: null });
    expect(await saveGamble(captain, { matchId: 3, pick: "loss" })).toEqual({ ok: true, data: { matchId: 3, pick: "loss", canChange: true } });
    expect(await saveGamble(captain, onMatch1)).toEqual({ ok: true, data: { ...onMatch1, canChange: true } });
    expect(await sql("select match_id from public.gambles")).toEqual([{ match_id: 1 }]);
    await playMatch(1, "first_half", admin);
    expect(await saveGamble(captain, onMatch1)).toMatchObject({ code: "gamble_final" });
    expect(await saveGamble(captain, { matchId: 3, pick: "win" })).toMatchObject({ code: "gamble_final" });
    expect(await myGamble(captain)).toEqual({ ok: true, data: { ...onMatch1, canChange: false } });
    expect(await myGamble(rival)).toEqual({ ok: true, data: null });
  });

  it("is locked for every team at the first kickoff, even teams that are not playing", async () => {
    const [other, idle] = [await createUser("captain", 6), await createUser("captain", 1)];
    await saveGamble(captain, { matchId: 3, pick: "win" });
    await saveGamble(other, { matchId: 5, pick: "win" });
    await playMatch(1, "first_half", admin); // 4 v 5
    for (const change of [{ matchId: 3, pick: "loss" }, { matchId: 6, pick: "win" }] as const) {
      expect(await saveGamble(captain, change)).toMatchObject({ code: "gamble_final" });
    }
    expect(await saveGamble(other, { matchId: 5, pick: "loss" })).toMatchObject({ code: "gamble_final" });
    expect(await saveGamble(idle, { matchId: 4, pick: "win" })).toMatchObject({ code: "gamble_final" }); // never placed one
    expect(await myGamble(captain)).toEqual({ ok: true, data: { matchId: 3, pick: "win", canChange: false } });
    expect(await myGamble(other)).toEqual({ ok: true, data: { matchId: 5, pick: "win", canChange: false } });
  });

  it("can be changed again if the first kickoff was a mistake and is undone", async () => {
    await saveGamble(captain, { matchId: 3, pick: "win" });
    await playMatch(1, "first_half", admin);
    await undoMatch(admin, await at(1));
    expect(await saveGamble(captain, { matchId: 3, pick: "loss" })).toMatchObject({ ok: true, data: { pick: "loss", canChange: true } });
  });

  it("can't slip through while the first match is starting, even from a team that isn't in it", async () => {
    const other = await createUser("captain", 1);
    await createLineups(1);
    const starting = await pg().connect();
    try {
      await starting.query("begin");
      await starting.query("select public.start_match(1::smallint, 0, $1, true)", [admin.id]);
      const save = saveGamble(other, { matchId: 4, pick: "loss" });
      expect(await Promise.race([save, new Promise((r) => setTimeout(r, 400, "waiting"))])).toBe("waiting");
      await starting.query("commit");
      expect(await save).toMatchObject({ code: "gamble_final" });
    } finally {
      starting.release();
    }
  });

  it("only takes a win or loss on the captain's own matches", async () => {
    expect(await saveGamble(captain, { matchId: 2, pick: "win" })).toMatchObject({ code: "team_not_in_match" });
    expect(await saveGamble(captain, { matchId: 10, pick: "win" })).toMatchObject({ code: "invalid_input" });
    expect(await saveGamble(captain, { matchId: 1, pick: "draw" as never })).toMatchObject({ code: "invalid_input" });
    expect(await saveGamble(captain, { ...onMatch1, teamId: 5 } as never)).toMatchObject({ code: "invalid_input" });
    expect(await saveGamble({ ...captain, teamId: 5 }, onMatch1)).toMatchObject({ code: "not_allowed" });
  });

  it("two saves at once leave one gamble", async () => {
    const results = await Promise.all([1, 3, 6].map((matchId) => saveGamble(captain, { matchId, pick: "win" })));
    expect(results.every((r) => r.ok)).toBe(true);
    expect(await sql("select 1 from public.gambles")).toHaveLength(1);
  });

  it("waits for a Start Match in progress, then is refused", async () => {
    await createLineups(1);
    const starting = await pg().connect();
    try {
      await starting.query("begin");
      await starting.query("select public.start_match(1::smallint, 0, $1, true)", [admin.id]);
      const save = saveGamble(captain, onMatch1);
      const early = await Promise.race([save, new Promise((r) => setTimeout(r, 400, "waiting"))]);
      expect(early).toBe("waiting");
      await starting.query("commit");
      expect(await save).toMatchObject({ code: "gamble_final" });
    } finally {
      starting.release();
    }
  });

  it("racing Start Match never leaves an unlocked or late gamble", async () => {
    await createLineups(1);
    for (let i = 0; i < 6; i++) {
      const [start, save] = await Promise.all([
        startMatch(admin, { ...(await at(1)), acceptMissingGamble: true }), saveGamble(captain, onMatch1)]);
      expect(start.ok).toBe(true);
      const rows = await sql<{ locked: boolean }>("select locked_at is not null as locked from public.gambles");
      if (save.ok) expect(rows).toEqual([{ locked: true }]);
      else {
        expect(save.code).toBe("gamble_final");
        expect(rows).toEqual([]);
      }
      await undoMatch(admin, await at(1));
      await sql("delete from public.gambles");
    }
  });
});

describe("opening", () => {
  const end = (fn: string) => sql(`select public.${fn}(1::smallint, (select version from public.matches where id = 1), $1)`, [admin.id]);

  it("happens at half time when an admin says so, for both teams", async () => {
    await saveGamble(captain, onMatch1);
    await saveGamble(rival, { matchId: 1, pick: "loss" });
    expect(await opened()).toEqual([]);
    await playMatch(1, "first_half", admin);
    expect(await opened()).toEqual([]);
    expect((await loadConsoleState(admin, 1)).openedGambles).toEqual([]);
    expect((await loadConsoleState(admin, 1)).sealedTeamIds).toBeNull();
    expect(await openGambles(admin, { matchId: 1 })).toMatchObject({ code: "match_not_half_time" });
    await end("end_first_half");
    expect(await opened()).toEqual([]);
    expect((await loadConsoleState(admin, 1)).sealedTeamIds?.sort()).toEqual([4, 5]);
    for (const user of [null, captain]) expect((await openGambles(user, { matchId: 1 })).ok).toBe(false);

    const both = await Promise.all([openGambles(admin, { matchId: 1 }), openGambles(admin, { matchId: 1 })]); // two laptops
    for (const result of both) expect(result).toMatchObject({ ok: true });
    expect(await opened()).toEqual([[1, 4, "win"], [1, 5, "loss"]]);
    expect((await loadConsoleState(admin, 1)).sealedTeamIds).toEqual([]);
    expect(await sql("select actor, after from public.audit_log where action = 'open_gamble' order by after->>'team_id'"))
      .toEqual([{ actor: admin.id, after: { team_id: 4, pick: "win" } }, { actor: admin.id, after: { team_id: 5, pick: "loss" } }]);
  });

  it("happens by itself, once, if it was forgotten until the second half", async () => {
    await saveGamble(captain, onMatch1);
    await playMatch(1, "second_half", admin);
    const all = await Promise.all([opened(), opened(), opened()]); // many people are watching
    for (const seen of all) expect(seen).toEqual([[1, 4, "win"]]);
    expect(await sql("select actor from public.audit_log where action = 'open_gamble'")).toEqual([{ actor: null }]);
    expect((await loadConsoleState(admin, 1)).openedGambles).toMatchObject([{ teamId: 4, pick: "win" }]);
  });

  it("leaves a gamble on another match sealed", async () => {
    await saveGamble(captain, { matchId: 3, pick: "win" });
    await playMatch(1, "finished", admin);
    expect(await opened()).toEqual([]);
    const state = await loadConsoleState(admin, 3);
    expect([state.sealedTeamIds, state.openedGambles]).toEqual([null, []]);
    expect(JSON.stringify(state)).not.toContain('"win"');
  });

  it("catches up later still, and stays open when half time is undone", async () => {
    await saveGamble(captain, onMatch1);
    await playMatch(1, "finished", admin, { home: 1 }); // nobody looked in between
    expect(await opened()).toEqual([[1, 4, "win"]]);
    for (let i = 0; i < 3; i++) await undoMatch(admin, await at(1));
    expect((await getMatch(1)).status).toBe("first_half");
    expect(await opened()).toEqual([[1, 4, "win"]]);
  });

  it("costs nothing and breaks nothing if the key is wrong, and works once it is right", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    await saveGamble(captain, onMatch1);
    await playMatch(1, "finished", admin, { away: 1 });
    vi.stubEnv("GAMBLE_KEY", Buffer.alloc(32, 7).toString("base64"));
    const data = await loadTournament();
    expect(data.openedGambles).toEqual([]);
    expect(gamblePoints(4, data.matches, data.events, data.gambles)).toMatchObject({ points: 0, status: "pending" });
    expect(quiet).toHaveBeenCalled();
    expect(JSON.stringify(quiet.mock.calls)).not.toMatch(/win|loss/);
    vi.unstubAllEnvs();
    expect(await opened()).toEqual([[1, 4, "win"]]);
    quiet.mockRestore();
  });

  it("the database refuses to open one early", async () => {
    await saveGamble(captain, onMatch1);
    await playMatch(1, "first_half", admin);
    const early = [sql("select public.open_due_gamble(id, 'win') from public.gambles"), sql("select public.open_due_gamble(id, 'win', $1) from public.gambles", [admin.id])];
    for (const attempt of early) await expect(attempt).rejects.toThrow("match_not_half_time");
    await end("end_first_half");
    await expect(sql("select public.open_due_gamble(id, 'win') from public.gambles")).rejects.toThrow("match_not_half_time");
    await expect(sql("select public.open_due_gamble(id, 'win', $1) from public.gambles", [rival.id])).rejects.toThrow("not_allowed");
  });
});

describe("secrecy", () => {
  it("keeps the pick out of the database, the logs and the public data before opening", async () => {
    const logged: unknown[] = [];
    const spies = (["log", "error", "warn", "info"] as const).map((k) => vi.spyOn(console, k).mockImplementation((...a) => { logged.push(...a); }));
    await saveGamble(captain, onMatch1);
    expect(await sql("select 1 from public.audit_log")).toEqual([]);
    await playMatch(1, "first_half", admin);
    const everything = JSON.stringify([
      await sql("select * from public.gambles"), await sql("select * from public.audit_log"), logged, await loadConsoleState(admin, 1)]);
    for (const secret of ['"win"', '"loss"', process.env.GAMBLE_KEY!]) expect(everything).not.toContain(secret);
    expect(JSON.stringify(await sql("select * from public.audit_log"))).not.toMatch(/gamble/i);
    const data = await loadTournament();
    expect([data.gambles, data.openedGambles]).toEqual([[], []]);
    spies.forEach((s) => s.mockRestore());
  });

  it("shows a pick only to the captain who made it, not to someone given the team afterwards", async () => {
    await saveGamble(captain, onMatch1);
    await sql("update public.profiles set role = 'viewer', team_id = null where user_id = $1", [captain.id]);
    await sql("update public.profiles set role = 'captain', team_id = 4 where user_id = $1", [admin.id]);
    expect(await myGamble({ ...admin, role: "captain", teamId: 4 })).toEqual({ ok: true, data: { matchId: 1, pick: null, canChange: true } });
  });

  it("hides a sealed pick from an account whose password an admin set, and shows it once opened", async () => {
    expect(await setPassword(admin, { userId: captain.id, password: PASSWORD })).toMatchObject({ ok: true });
    try {
      expect(await saveGamble(captain, onMatch1)).toMatchObject({ data: { pick: "win" } }); // just typed in
      expect(await myGamble(captain)).toMatchObject({ data: { matchId: 1, pick: null } });
      await playMatch(1, "second_half", admin);
      await opened();
      expect(await myGamble(captain)).toMatchObject({ data: { pick: "win" } });
    } finally {
      await sql("update public.profiles set password_by_admin_at = null where user_id = $1", [captain.id]);
    }
  });
});

describe("undo, walkover and the last group match", () => {
  it("undoing the start does not unlock a gamble", async () => {
    await saveGamble(captain, onMatch1);
    await playMatch(1, "first_half", admin);
    await undoMatch(admin, await at(1));
    expect(await saveGamble(captain, onMatch1)).toMatchObject({ code: "gamble_used" });
  });

  it("a walkover cancels the gamble, and undoing it brings it back", async () => {
    await saveGamble(captain, onMatch1);
    await playMatch(1, "first_half", admin);
    await setWalkover(admin, { ...(await at(1)), winnerTeamId: 5 });
    expect(await myGamble(captain)).toEqual({ ok: true, data: null });
    expect((await loadTournament()).gambles).toEqual([{ matchId: 1, teamId: 4, openedPick: null }]);
    await undoMatch(admin, await at(1));
    expect(await myGamble(captain)).toMatchObject({ ok: true, data: onMatch1 });

    await setWalkover(admin, { ...(await at(1)), winnerTeamId: 5 });
    expect(await saveGamble(captain, { matchId: 3, pick: "win" })).toMatchObject({ ok: true });
    expect(await saveGamble(captain, { matchId: 3, pick: "loss" })).toMatchObject({ code: "gamble_final" }); // only once
    await undoMatch(admin, await at(1));
    expect(await myGamble(captain)).toMatchObject({ ok: true, data: { matchId: 3 } }); // the newer one stands
  });

  it("warns at the first kickoff about every team without a gamble, and never again", async () => {
    await saveGamble(captain, { matchId: 6, pick: "win" });
    await createLineups(1);
    expect(await startMatch(admin, await at(1))).toMatchObject({ code: "gamble_missing", teamIds: [1, 2, 3, 5, 6] });
    expect((await getMatch(1)).status).toBe("scheduled");
    expect(await saveGamble(rival, { matchId: 1, pick: "win" })).toMatchObject({ ok: true }); // still in time
    expect(await startMatch(admin, { ...(await at(1)), acceptMissingGamble: true })).toMatchObject({ ok: true });
    await sql("update public.matches set status = 'finished', finished_at = now() where id = 1");
    await createLineups(2);
    expect(await startMatch(admin, await at(2))).toMatchObject({ ok: true }); // 2 v 3, too late to place one
  });

  it("warns before the last match of a team whose gamble a walkover cancelled", async () => {
    await saveGamble(captain, { matchId: 3, pick: "win" });
    await playMatch(1, "finished", admin);
    await setWalkover(admin, { ...(await at(3)), winnerTeamId: 6 });
    await createLineups(6);
    expect(await startMatch(admin, await at(6))).toMatchObject({ code: "gamble_missing", teamIds: [4] });
    expect(await saveGamble(captain, { matchId: 6, pick: "win" })).toMatchObject({ ok: true });
    expect(await startMatch(admin, await at(6))).toMatchObject({ ok: true });
  });
});
