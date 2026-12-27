import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadConsoleState } from "@/app/console/load";
import { loadTournament } from "@/lib/server/data";
import { myGamble, openGambles, saveGamble } from "@/lib/server/gambles";
import { setWalkover, startMatch, undoMatch } from "@/lib/server/matches";
import type { AppUser } from "@/lib/server/roles";
import { gamblePoints } from "@/lib/tournament";
import { pg, resetDb, sql } from "../helpers/db";
import { createLineups, createSquads, createUser, getMatch, playMatch } from "../helpers/factories";

let organizer: AppUser, captain: AppUser, rival: AppUser;

const at = async (matchId: number) => ({ matchId, expectedVersion: (await getMatch(matchId)).version });
/** What Inter Mommy (4) usually does. */
const onMatch1 = { matchId: 1, pick: "win" } as const;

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
    expect(await saveGamble(captain, { matchId: 3, pick: "loss" })).toEqual({ ok: true, data: { matchId: 3, pick: "loss" } });
    expect(await saveGamble(captain, onMatch1)).toEqual({ ok: true, data: onMatch1 });
    expect(await sql("select match_id from public.gambles")).toEqual([{ match_id: 1 }]);
    await playMatch(1, "first_half", organizer);
    expect(await saveGamble(captain, onMatch1)).toMatchObject({ code: "gamble_locked" });
    expect(await saveGamble(captain, { matchId: 3, pick: "win" })).toMatchObject({ code: "gamble_used" });
    expect(await myGamble(captain)).toMatchObject({ ok: true, data: onMatch1 });
    expect(await myGamble(rival)).toEqual({ ok: true, data: null });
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
      await starting.query("select public.start_match(1::smallint, 0, $1)", [organizer.id]);
      const save = saveGamble(captain, onMatch1);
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
        startMatch(organizer, await at(1)), saveGamble(captain, onMatch1)]);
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
  const opened = async () => (await loadTournament()).openedGambles.map((g) => [g.matchId, g.teamId, g.pick]);
  const end = (fn: string) => sql(`select public.${fn}(1::smallint, (select version from public.matches where id = 1), $1)`, [organizer.id]);

  it("happens at half time when an organizer says so, for both teams", async () => {
    await saveGamble(captain, onMatch1);
    await saveGamble(rival, { matchId: 1, pick: "loss" });
    expect(await opened()).toEqual([]);
    await playMatch(1, "first_half", organizer);
    expect(await opened()).toEqual([]);
    expect((await loadConsoleState(organizer, 1)).openedGambles).toEqual([]);
    expect((await loadConsoleState(organizer, 1)).sealedTeamIds).toBeNull();
    expect(await openGambles(organizer, { matchId: 1 })).toMatchObject({ code: "match_not_half_time" });
    await end("end_first_half");
    expect(await opened()).toEqual([]);
    expect((await loadConsoleState(organizer, 1)).sealedTeamIds?.sort()).toEqual([4, 5]);
    for (const user of [null, captain]) expect((await openGambles(user, { matchId: 1 })).ok).toBe(false);

    const both = await Promise.all([openGambles(organizer, { matchId: 1 }), openGambles(organizer, { matchId: 1 })]); // two laptops
    for (const result of both) expect(result).toMatchObject({ ok: true });
    expect(await opened()).toEqual([[1, 4, "win"], [1, 5, "loss"]]);
    expect((await loadConsoleState(organizer, 1)).sealedTeamIds).toEqual([]);
    expect(await sql("select actor, after from public.audit_log where action = 'open_gamble' order by after->>'team_id'"))
      .toEqual([{ actor: organizer.id, after: { team_id: 4, pick: "win" } }, { actor: organizer.id, after: { team_id: 5, pick: "loss" } }]);
  });

  it("happens by itself, once, if it was forgotten until the second half", async () => {
    await saveGamble(captain, onMatch1);
    await playMatch(1, "second_half", organizer);
    const all = await Promise.all([opened(), opened(), opened()]); // many people are watching
    for (const seen of all) expect(seen).toEqual([[1, 4, "win"]]);
    expect(await sql("select actor from public.audit_log where action = 'open_gamble'")).toEqual([{ actor: null }]);
    expect((await loadConsoleState(organizer, 1)).openedGambles).toMatchObject([{ teamId: 4, pick: "win" }]);
  });

  it("leaves a gamble on another match sealed", async () => {
    await saveGamble(captain, { matchId: 3, pick: "win" });
    await playMatch(1, "finished", organizer);
    expect(await opened()).toEqual([]);
    const state = await loadConsoleState(organizer, 3);
    expect([state.sealedTeamIds, state.openedGambles]).toEqual([null, []]);
    expect(JSON.stringify(state)).not.toContain('"win"');
  });

  it("catches up later still, and stays open when half time is undone", async () => {
    await saveGamble(captain, onMatch1);
    await playMatch(1, "finished", organizer, { home: 1 }); // nobody looked in between
    expect(await opened()).toEqual([[1, 4, "win"]]);
    for (let i = 0; i < 3; i++) await undoMatch(organizer, await at(1));
    expect((await getMatch(1)).status).toBe("first_half");
    expect(await opened()).toEqual([[1, 4, "win"]]);
  });

  it("costs nothing and breaks nothing if the key is wrong, and works once it is right", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    await saveGamble(captain, onMatch1);
    await playMatch(1, "finished", organizer, { away: 1 });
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
    await playMatch(1, "first_half", organizer);
    const early = [sql("select public.open_due_gamble(id, 'win') from public.gambles"), sql("select public.open_due_gamble(id, 'win', $1) from public.gambles", [organizer.id])];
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
    await playMatch(1, "first_half", organizer);
    const everything = JSON.stringify([
      await sql("select * from public.gambles"), await sql("select * from public.audit_log"), logged, await loadConsoleState(organizer, 1)]);
    for (const secret of ['"win"', '"loss"', process.env.GAMBLE_KEY!]) expect(everything).not.toContain(secret);
    expect(JSON.stringify(await sql("select * from public.audit_log"))).not.toMatch(/gamble/i);
    const data = await loadTournament();
    expect([data.gambles, data.openedGambles]).toEqual([[], []]);
    spies.forEach((s) => s.mockRestore());
  });

  it("shows a pick only to the captain who made it, not to someone given the team afterwards", async () => {
    await saveGamble(captain, onMatch1);
    await sql("update public.profiles set role = 'viewer', team_id = null where user_id = $1", [captain.id]);
    await sql("update public.profiles set role = 'captain', team_id = 4 where user_id = $1", [organizer.id]);
    expect(await myGamble({ ...organizer, role: "captain", teamId: 4 })).toEqual({ ok: true, data: { matchId: 1, pick: null } });
  });
});

describe("undo, walkover and the last group match", () => {
  it("undoing the start does not unlock a gamble", async () => {
    await saveGamble(captain, onMatch1);
    await playMatch(1, "first_half", organizer);
    await undoMatch(organizer, await at(1));
    expect(await saveGamble(captain, onMatch1)).toMatchObject({ code: "gamble_used" });
  });

  it("a walkover cancels the gamble, and undoing it brings it back", async () => {
    await saveGamble(captain, onMatch1);
    await playMatch(1, "first_half", organizer);
    await setWalkover(organizer, { ...(await at(1)), winnerTeamId: 5 });
    expect(await myGamble(captain)).toEqual({ ok: true, data: null });
    expect((await loadTournament()).gambles).toEqual([{ matchId: 1, teamId: 4, openedPick: null }]);
    await undoMatch(organizer, await at(1));
    expect(await myGamble(captain)).toMatchObject({ ok: true, data: onMatch1 });

    await setWalkover(organizer, { ...(await at(1)), winnerTeamId: 5 });
    expect(await saveGamble(captain, { matchId: 3, pick: "win" })).toMatchObject({ ok: true });
    await undoMatch(organizer, await at(1));
    expect(await myGamble(captain)).toMatchObject({ ok: true, data: { matchId: 3 } }); // the newer one stands
  });

  it("warns before a team's last group match if it has not gambled", async () => {
    await playMatch(1, "finished", organizer);
    await playMatch(3, "finished", organizer);
    await createLineups(6);
    expect(await startMatch(organizer, await at(6))).toMatchObject({ code: "gamble_missing", teamIds: [4] });
    expect((await getMatch(6)).status).toBe("scheduled");
    await saveGamble(captain, { matchId: 6, pick: "win" });
    expect(await startMatch(organizer, await at(6))).toMatchObject({ ok: true });
    await undoMatch(organizer, await at(6));
    await sql("delete from public.gambles");
    expect(await startMatch(organizer, { ...(await at(6)), acceptMissingGamble: true })).toMatchObject({ ok: true });
  });
});
