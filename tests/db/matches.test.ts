import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { loadTournament } from "@/lib/server/data";
import { editEvent, recordEvent, restoreEvent, voidEvent } from "@/lib/server/events";
import {
  confirmBracket, endFirstHalf, endGolden, endSecondHalf, finishShootout, recordToss, setBreak, setDelay, setHalfLength, setLineup,
  setStoppage, setWalkover, startGolden, startMatch, startSecondHalf, undoMatch,
} from "@/lib/server/matches";
import type { AppUser } from "@/lib/server/roles";
import type { EventType } from "@/lib/types";
import { resetDb, sql } from "../helpers/db";
import { addEvents, createLineups, createSquads, createUser, getMatch, playGroupStage, playMatch, type Squads } from "../helpers/factories";

let admin: AppUser, second: AppUser, squads: Squads;
beforeEach(async () => {
  await resetDb();
  admin = await createUser("admin");
  second = await createUser("admin", null, "admin2");
  squads = await createSquads();
});

const at = async (matchId: number) => ({ matchId, expectedVersion: (await getMatch(matchId)).version });
const event = (teamId: number, type: EventType, over = {}) =>
  ({ id: randomUUID(), matchId: 1, teamId, type, half: 1 as const, clockMs: 5000, occurredAt: new Date().toISOString(), ...over });

describe("seed data", () => {
  it("matches SPEC section 2", async () => {
    const { teams, matches } = await loadTournament();
    const name = (id: number | null) => teams.find((t) => t.id === id)?.shortName ?? "?";
    const time = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" });
    expect(matches.map((m) => `${time(m.plannedAt)} ${name(m.homeTeamId)}-${name(m.awayTeamId)} ${m.stage} ${m.breakBeforeMin}`)).toEqual([
      "09:20 INT-GOO group 0", "09:55 REV-CB11 group 0", "10:30 KHS-GOO group 0", "11:05 NPO-REV group 0", "11:40 INT-CB11 group 0",
      "12:15 NPO-KHS group 0", "12:50 GOO-CB11 group 0", "13:40 KHS-REV group 15", "14:15 NPO-INT group 0",
      "15:10 ?-? q1 20", "15:49 ?-? eliminator 0", "16:38 ?-? q2 10", "17:27 ?-? final 10"]);
    expect(matches.every((m) => m.plannedAt.startsWith("2027-01-01") && m.halfLengthS === (m.id === 13 ? 1020 : m.id >= 10 ? 900 : 780))).toBe(true);
  });
});

describe("line-ups and starting", () => {
  it("needs six starters with one keeper on both sides", async () => {
    const home = squads[4].playerIds, away = squads[5].playerIds;
    const line = (teamId: number, ids: typeof home, n = 6, keeper: string | null = ids[0]) =>
      setLineup(admin, { matchId: 1, teamId, starters: ids.slice(0, n), keeperId: keeper, bench: ids.slice(n) });
    expect(await startMatch(admin, await at(1))).toMatchObject({ code: "lineup_incomplete", teamIds: [4] });
    expect(await line(4, home)).toMatchObject({ ok: true });
    expect(await line(5, away, 5)).toMatchObject({ ok: true });
    expect(await startMatch(admin, await at(1))).toMatchObject({ code: "lineup_incomplete", teamIds: [5] });
    expect(await line(5, away, 6, null)).toMatchObject({ ok: true });
    expect(await startMatch(admin, await at(1))).toMatchObject({ code: "lineup_incomplete", teamIds: [5] });
    expect(await line(5, away)).toMatchObject({ ok: true });
    expect(await startMatch(admin, { ...(await at(1)), acceptMissingGamble: true })).toMatchObject({ ok: true, data: { status: "first_half", version: 1 } });
    expect(await line(5, away)).toMatchObject({ code: "match_not_scheduled" });
  });

  it("refuses impossible line-ups", async () => {
    const ids = squads[4].playerIds;
    const base = { matchId: 1, teamId: 4, keeperId: ids[0] };
    expect(await setLineup(admin, { ...base, starters: [ids[0], ids[0]] })).toMatchObject({ code: "player_not_in_team" });
    expect(await setLineup(admin, { ...base, starters: [ids[0], squads[5].playerIds[0]] })).toMatchObject({ code: "player_not_in_team" });
    expect(await setLineup(admin, { ...base, starters: ids.slice(1, 7) })).toMatchObject({ code: "invalid_lineup" });
    expect(await setLineup(admin, { ...base, teamId: 1, starters: [] , keeperId: null })).toMatchObject({ code: "team_not_in_match" });
  });

  it("lets only one of two simultaneous starts through", async () => {
    await createLineups(1);
    const results = await Promise.all([startMatch(admin, { matchId: 1, expectedVersion: 0, acceptMissingGamble: true }), startMatch(second, { matchId: 1, expectedVersion: 0, acceptMissingGamble: true })]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toMatchObject({ code: "stale_version" });
  });

  it("allows one live match, even when two different ones start together", async () => {
    await createLineups(1);
    await createLineups(2);
    const results = await Promise.all([startMatch(admin, { matchId: 1, expectedVersion: 0, acceptMissingGamble: true }), startMatch(second, { matchId: 2, expectedVersion: 0, acceptMissingGamble: true })]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toMatchObject({ code: "another_match_live" });
  });

  it("needs known teams", async () => {
    expect(await startMatch(admin, await at(10))).toMatchObject({ code: "teams_unknown" });
  });
});

describe("playing a match", () => {
  it("goes through every state in order and refuses the wrong ones", async () => {
    await playMatch(1, "first_half", admin);
    expect(await startSecondHalf(admin, await at(1))).toMatchObject({ code: "match_not_half_time" });
    expect(await endSecondHalf(admin, await at(1))).toMatchObject({ code: "match_not_second_half" });
    expect(await endFirstHalf(admin, { matchId: 1, expectedVersion: 0 })).toMatchObject({ code: "stale_version" });
    expect(await endFirstHalf(admin, await at(1))).toMatchObject({ ok: true, data: { status: "half_time" } });
    expect(await startSecondHalf(admin, await at(1))).toMatchObject({ ok: true, data: { status: "second_half" } });
    const end = await endSecondHalf(admin, await at(1));
    expect(end).toMatchObject({ ok: true, data: { status: "finished", version: 4 } });
    if (end.ok) expect(end.data.finishedAt).toBe(end.data.h2EndedAt);
    expect(await finishShootout(admin, await at(1))).toMatchObject({ code: "match_not_penalties" });
  });

  it("uses the time a queued change happened, within reason", async () => {
    await playMatch(1, "first_half", admin);
    await sql("update public.matches set h1_started_at = now() - interval '20 minutes' where id = 1");
    const occurredAt = new Date(Date.now() - 5 * 60_000).toISOString();
    const change = { matchId: 1, expectedVersion: 1, occurredAt };
    expect(await endFirstHalf(admin, change)).toMatchObject({ ok: true, data: { h1EndedAt: occurredAt, version: 2 } });

    const early = await startSecondHalf(admin, { matchId: 1, expectedVersion: 2, occurredAt: "2020-01-01T00:00:00Z" });
    expect(early).toMatchObject({ ok: true, data: { h2StartedAt: occurredAt } }); // never before the previous stamp
    const late = await endSecondHalf(admin, { matchId: 1, expectedVersion: 3, occurredAt: "2099-01-01T00:00:00Z" });
    expect(late.ok && Date.parse(late.data.h2EndedAt!)).toBeLessThan(Date.now() + 5000); // never in the future
  });

  it("answers a repeated request with the current version, for every change that can be queued", async () => {
    await playGroupStage(admin);
    await confirmBracket(admin, { order: [1, 2, 3, 4] });
    await playMatch(10, "first_half", admin);
    let version = (await getMatch(10)).version;
    const steps = [
      [endFirstHalf, "half_time"], [startSecondHalf, "second_half"], [endSecondHalf, "second_half"], [startGolden, "second_half"],
      [endGolden, "penalties"], [finishShootout, "finished"]] as const;
    const first = { matchId: 10, expectedVersion: version, requestId: randomUUID() };
    for (const [step, status] of steps) {
      if (status === "finished") await addEvents(10, 1, "shootout_scored", 1, admin, 2);
      const request = status === "half_time" ? first : { matchId: 10, expectedVersion: version, requestId: randomUUID() };
      // The lost response and its retry may even overlap.
      for (const r of await Promise.all([step(admin, request), step(admin, request)])) {
        expect(r).toMatchObject({ ok: true, data: { status, version: version + 1 } });
      }
      version += 1;
      expect(await step(admin, { ...request, requestId: randomUUID() })).toMatchObject({ code: "stale_version" });
    }
    expect(await endFirstHalf(second, first)).toMatchObject({ ok: true, data: { status: "finished", version } }); // much later
    expect(await startSecondHalf(admin, first)).toMatchObject({ code: "request_id_conflict" });
    expect(await sql("select 1 from public.audit_log where target = 'match:10' and action <> 'set_lineup'")).toHaveLength(7);
  });

  it("repeats stoppage harmlessly, and lets a refused request be tried again", async () => {
    await playMatch(1, "first_half", admin);
    const request = { matchId: 1, half: 1 as const, seconds: 60, requestId: randomUUID() };
    expect(await setStoppage(admin, request)).toMatchObject({ ok: true, data: { h1StoppageS: 60, version: 1 } });
    await setStoppage(second, { ...request, seconds: 180, requestId: randomUUID() });
    const later = { matchId: 1, half: 2 as const, seconds: 60, requestId: randomUUID() };
    expect(await setStoppage(admin, later)).toMatchObject({ code: "half_not_in_play" });
    await endFirstHalf(admin, await at(1));
    expect(await setStoppage(admin, request)).toMatchObject({ ok: true, data: { h1StoppageS: 180, version: 2 } });
    await startSecondHalf(admin, await at(1));
    expect(await setStoppage(admin, later)).toMatchObject({ ok: true, data: { h2StoppageS: 60, version: 3 } });
  });

  it("changes stoppage, delay, break and half length", async () => {
    expect(await setStoppage(admin, { matchId: 1, half: 1, seconds: 60 })).toMatchObject({ code: "half_not_in_play" });
    expect(await setHalfLength(admin, { matchId: 1, seconds: 600 })).toMatchObject({ ok: true, data: { halfLengthS: 600, version: 0 } });
    expect(await setDelay(admin, { matchId: 2, minutes: 5 })).toMatchObject({ ok: true, data: { delayMin: 5 } });
    expect(await setBreak(admin, { matchId: 8, minutes: 30, label: "Lunch" })).toMatchObject({ ok: true, data: { breakBeforeMin: 30, breakLabel: "Lunch" } });
    await playMatch(1, "first_half", admin);
    expect(await setStoppage(admin, { matchId: 1, half: 1, seconds: 120 })).toMatchObject({ ok: true, data: { h1StoppageS: 120, version: 1 } });
    expect(await setStoppage(admin, { matchId: 1, half: 2, seconds: 60 })).toMatchObject({ code: "half_not_in_play" });
    expect(await setDelay(admin, { matchId: 1, minutes: 5 })).toMatchObject({ code: "match_not_scheduled" });
  });

  it("walkovers finish a match and can be undone to where it was", async () => {
    expect(await setWalkover(admin, { ...(await at(1)), winnerTeamId: 1 })).toMatchObject({ code: "team_not_in_match" });
    expect(await setWalkover(admin, { ...(await at(1)), winnerTeamId: 5 })).toMatchObject({ ok: true, data: { status: "finished", walkoverWinnerId: 5 } });
    expect(await recordEvent(admin, event(4, "goal"))).toMatchObject({ code: "match_not_started" });
    expect(await undoMatch(admin, await at(1))).toMatchObject({ ok: true, data: { status: "scheduled", walkoverWinnerId: null, finishedAt: null } });
    await playMatch(1, "half_time", admin);
    await setWalkover(admin, { ...(await at(1)), winnerTeamId: 4 });
    expect(await undoMatch(admin, await at(1))).toMatchObject({ ok: true, data: { status: "half_time" } });
  });

  it("undoes one state at a time and logs it", async () => {
    await playMatch(1, "finished", admin, { home: 1 });
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      const r = await undoMatch(admin, await at(1));
      if (r.ok) seen.push(r.data.status);
    }
    expect(seen).toEqual(["second_half", "half_time", "first_half", "scheduled"]);
    expect(await getMatch(1)).toMatchObject({ h1_started_at: null, h1_ended_at: null, h2_started_at: null, h2_ended_at: null, finished_at: null });
    expect(await undoMatch(admin, await at(1))).toMatchObject({ code: "nothing_to_undo" });
    expect((await loadTournament()).events.every((e) => e.voided)).toBe(true); // nothing has happened in it now
    expect(await sql("select 1 from public.audit_log where action = 'undo_match_state'")).toHaveLength(4);
  });

  it("will not reopen a match while another is live", async () => {
    await playMatch(1, "finished", admin);
    await playMatch(2, "first_half", admin);
    expect(await undoMatch(admin, await at(1))).toMatchObject({ code: "another_match_live" });
  });
});

describe("events", () => {
  beforeEach(async () => { await playMatch(1, "first_half", admin); });

  it("recording twice stores once", async () => {
    const e = event(4, "goal", { playerId: squads[4].playerIds[5], relatedPlayerId: squads[4].playerIds[4] });
    const [a, b] = await Promise.all([recordEvent(admin, e), recordEvent(admin, e)]);
    expect(a).toMatchObject({ ok: true, data: { id: e.id, voided: false } });
    expect(b).toEqual(a);
    expect((await loadTournament()).events).toHaveLength(1);
    expect(await recordEvent(admin, { ...e, matchId: 2 })).toMatchObject({ code: "event_id_conflict" });
    await voidEvent(admin, { id: e.id });
    expect(await recordEvent(admin, e)).toMatchObject({ ok: true, data: { voided: true } }); // a late retry does not undo the undo
  });

  it("repeated edits, voids and restores do not override what happened since", async () => {
    const { id, teamId, half, clockMs } = event(4, "goal");
    await recordEvent(admin, event(4, "goal", { id }));
    const edit = { id, teamId, half, clockMs, type: "shot" as const, requestId: randomUUID() };
    const [undo, restore] = [{ id, requestId: randomUUID() }, { id, requestId: randomUUID() }];
    expect(await editEvent(admin, edit)).toMatchObject({ ok: true, data: { type: "shot" } });
    await editEvent(second, { ...edit, type: "corner", requestId: randomUUID() });
    expect(await editEvent(admin, edit)).toMatchObject({ ok: true, data: { type: "corner" } });
    expect(await voidEvent(admin, undo)).toMatchObject({ ok: true, data: { voided: true } });
    expect(await editEvent(admin, edit)).toMatchObject({ ok: true, data: { voided: true } });
    expect(await restoreEvent(admin, restore)).toMatchObject({ ok: true, data: { voided: false } });
    expect(await voidEvent(admin, undo)).toMatchObject({ ok: true, data: { voided: false } });
    await voidEvent(second, { id });
    expect(await restoreEvent(admin, restore)).toMatchObject({ ok: true, data: { voided: true } });
    expect(await voidEvent(second, { id })).toMatchObject({ ok: true, data: { voided: true } }); // also without an id
  });

  it("checks team, players, half and shootout", async () => {
    const [p, q] = squads[4].playerIds;
    const code = async (e: Parameters<typeof recordEvent>[1]) => { const r = await recordEvent(admin, e); return r.ok ? "ok" : r.code; };
    expect(await code(event(1, "goal"))).toBe("team_not_in_match");
    expect(await code(event(5, "goal", { playerId: p }))).toBe("player_not_in_team");
    expect(await code(event(4, "sub", { playerId: p }))).toBe("invalid_event");
    expect(await code(event(4, "keeper"))).toBe("invalid_event");
    expect(await code(event(4, "keeper", { playerId: p, relatedPlayerId: q }))).toBe("invalid_event");
    expect(await code(event(4, "keeper", { playerId: p }))).toBe("ok");
    expect(await code(event(4, "goal", { playerId: p, relatedPlayerId: p }))).toBe("invalid_event");
    expect(await code(event(4, "foul", { playerId: p, relatedPlayerId: q }))).toBe("invalid_event");
    expect(await code(event(4, "goal", { half: 2 }))).toBe("match_not_started");
    expect(await code(event(4, "shootout_scored"))).toBe("match_not_penalties");
    expect(await code(event(4, "goal", { clockMs: -1 }))).toBe("invalid_input");
    expect(await code(event(4, "sub", { playerId: p, relatedPlayerId: q }))).toBe("ok");
    expect(await code(event(4, "goal", { occurredAt: "2099-01-01T00:00:00Z" }))).toBe("ok");
    expect((await loadTournament()).events.every((e) => Date.parse(e.occurredAt) < Date.now() + 5000)).toBe(true);
  });

  it("edits, voids and restores, including after full time", async () => {
    const e = event(4, "goal");
    await recordEvent(admin, e);
    await endFirstHalf(admin, await at(1));
    await startSecondHalf(admin, await at(1));
    await endSecondHalf(admin, await at(1));
    const { id, teamId, half, clockMs } = e;
    expect(await editEvent(admin, { id, teamId, half, clockMs, type: "own_goal" })).toMatchObject({ ok: true, data: { type: "own_goal" } });
    expect(await voidEvent(admin, { id })).toMatchObject({ ok: true, data: { voided: true } });
    expect(await voidEvent(admin, { id })).toMatchObject({ ok: true });
    expect(await editEvent(admin, { id, teamId, half, clockMs, type: "goal" })).toMatchObject({ code: "event_voided" });
    expect(await restoreEvent(admin, { id })).toMatchObject({ ok: true, data: { voided: false } });
    expect(await voidEvent(admin, { id: randomUUID() })).toMatchObject({ code: "event_not_found" });
    const actions = await sql<{ action: string }>("select action from public.audit_log where target = $1 order by id", ["event:" + id]);
    expect(actions.map((a) => a.action)).toEqual(["record_event", "edit_event", "void_event", "restore_event"]);
  });
});

describe("knockouts", () => {
  beforeEach(async () => { await playGroupStage(admin); });
  const teamsOf = async (id: number) => { const m = await getMatch(id); return [m.home_team_id, m.away_team_id]; };

  it("runs from the confirmed table to the final", async () => {
    expect(await confirmBracket(admin, { order: [1, 1, 2, 3] })).toMatchObject({ code: "invalid_order" });
    expect(await confirmBracket(admin, { order: [1, 2, 3, 4, 5, 6] })).toMatchObject({ ok: true, data: [{ homeTeamId: 1, awayTeamId: 2 }, { homeTeamId: 3, awayTeamId: 4 }] });

    // Qualifier 1: level, so penalties decide it.
    await playMatch(10, "penalties", admin, { home: 1, away: 1 });
    expect(await finishShootout(admin, await at(10))).toMatchObject({ code: "no_winner" });
    await addEvents(10, 2, "shootout_scored", 1, admin, 2);
    expect(await finishShootout(admin, await at(10))).toMatchObject({ ok: true, data: { status: "finished" } });
    expect([await teamsOf(12), await teamsOf(13)]).toEqual([[1, null], [2, null]]);

    // Undo returns to penalties and empties the next matches.
    expect(await undoMatch(admin, await at(10))).toMatchObject({ ok: true, data: { status: "penalties" } });
    expect([await teamsOf(12), await teamsOf(13)]).toEqual([[null, null], [null, null]]);
    await finishShootout(admin, await at(10));

    // Correcting a goal after full time moves the winner too; making it level without a shootout is refused.
    await playMatch(11, "finished", admin, { home: 1 });
    expect(await teamsOf(12)).toEqual([1, 3]);
    await addEvents(11, 4, "goal", 1, admin).then(() => { throw new Error("should be refused"); }, (e) => expect(e.message).toBe("no_winner"));
    const [goal] = (await loadTournament()).events.filter((e) => e.matchId === 11);
    if (!goal) throw new Error("no goal");
    expect(await editEvent(admin, { id: goal.id, teamId: 4, type: "goal", half: 1, clockMs: 1000 })).toMatchObject({ ok: true });
    expect(await teamsOf(12)).toEqual([1, 4]);

    await playMatch(12, "first_half", admin);
    expect(await undoMatch(admin, await at(11))).toMatchObject({ ok: false });
    expect(await editEvent(admin, { id: goal.id, teamId: 3, type: "goal", half: 1, clockMs: 1000 })).toMatchObject({ code: "later_match_started" });
    expect(await editEvent(admin, { id: goal.id, teamId: 4, type: "penalty_goal", half: 1, clockMs: 1000 })).toMatchObject({ ok: true });
    expect(await setWalkover(admin, { ...(await at(12)), winnerTeamId: 4 })).toMatchObject({ ok: true });
    expect(await undoMatch(admin, await at(11))).toMatchObject({ code: "later_match_started" });
    expect(await teamsOf(13)).toEqual([2, 4]);
    await playMatch(13, "finished", admin, { away: 2 });
    expect(await confirmBracket(admin, { order: [2, 1, 3, 4] })).toMatchObject({ code: "later_match_started" });
  });

  it("reopening a group match clears the bracket until it is confirmed again", async () => {
    await confirmBracket(admin, { order: [1, 2, 3, 4] });
    await createLineups(10);
    expect(await undoMatch(admin, await at(9))).toMatchObject({ ok: true });
    expect([await teamsOf(10), await teamsOf(11)]).toEqual([[null, null], [null, null]]);
    expect(await sql("select 1 from public.lineups where match_id = 10")).toEqual([]);
    expect(await confirmBracket(admin, { order: [1, 2, 3, 4] })).toMatchObject({ code: "group_stage_unfinished" });
  });

  it("undoing penalties discards the kicks", async () => {
    await confirmBracket(admin, { order: [1, 2, 3, 4] });
    await playMatch(10, "penalties", admin);
    await addEvents(10, 1, "shootout_scored", 2, admin, 2);
    expect(await undoMatch(admin, await at(10))).toMatchObject({ ok: true, data: { status: "second_half", goldenEndedAt: null } });
    await endGolden(admin, await at(10));
    expect(await finishShootout(admin, await at(10))).toMatchObject({ code: "no_winner" });
  });
});

describe("the Golden Period", () => {
  beforeEach(async () => {
    await playGroupStage(admin);
    await confirmBracket(admin, { order: [1, 2, 3, 4] });
    await playMatch(10, "second_half", admin, { home: 1, away: 1 });
  });
  const now = async () => (await loadTournament()).matches.find((m) => m.id === 10)!;

  it("follows a level knockout, and a goal in it wins", async () => {
    expect(await startGolden(admin, await at(10))).toMatchObject({ code: "match_not_golden" });
    expect(await endSecondHalf(admin, await at(10))).toMatchObject({ ok: true, data: { status: "second_half", finishedAt: null } });
    expect(await endSecondHalf(admin, await at(10))).toMatchObject({ code: "match_not_golden" });
    expect(await endGolden(admin, await at(10))).toMatchObject({ code: "match_not_golden" }); // it has to be played
    expect(await startGolden(admin, await at(10))).toMatchObject({ ok: true });
    await addEvents(10, 2, "goal", 1, admin, 2);
    expect(await endGolden(admin, await at(10))).toMatchObject({ ok: true, data: { status: "finished" } });
    const m = await now();
    expect(m.finishedAt).toBe(m.goldenEndedAt);
    expect(await sql("select home_team_id from public.matches where id = 13")).toEqual([{ home_team_id: 2 }]);
    // Won in the period, so undo goes back into it and never to penalties.
    expect(await undoMatch(admin, await at(10))).toMatchObject({ ok: true, data: { status: "second_half", goldenEndedAt: null } });
  });

  it("is not needed when a correction breaks the tie", async () => {
    await endSecondHalf(admin, await at(10));
    await addEvents(10, 1, "goal", 1, admin);
    expect(await startGolden(admin, await at(10))).toMatchObject({ code: "match_not_golden" });
    expect(await endGolden(admin, await at(10))).toMatchObject({ ok: true, data: { status: "finished", goldenStartedAt: null } });
  });

  it("goes with what was recorded in it when its start is undone", async () => {
    await endSecondHalf(admin, await at(10));
    await startGolden(admin, await at(10));
    const m = await now();
    const clockMs = Date.parse(m.goldenStartedAt!) - Date.parse(m.h2StartedAt!) + 1000;
    expect(await recordEvent(admin, { id: randomUUID(), matchId: 10, teamId: 1, type: "goal", half: 2, clockMs, occurredAt: new Date().toISOString() })).toMatchObject({ ok: true });
    expect(await undoMatch(admin, await at(10))).toMatchObject({ ok: true, data: { goldenStartedAt: null, h2EndedAt: m.h2EndedAt } });
    expect((await loadTournament()).events.filter((e) => e.matchId === 10 && !e.voided)).toHaveLength(2);
    expect(await undoMatch(admin, await at(10))).toMatchObject({ ok: true, data: { status: "second_half", h2EndedAt: null } });
  });

  it("is only for knockouts", async () => {
    await undoMatch(admin, await at(9));
    expect(await endGolden(admin, await at(9))).toMatchObject({ ok: false });
  });
});

it("lets a sent-off player come back with a sub of themselves", async () => {
  await playMatch(1, "first_half", admin);
  const player = squads[4].playerIds[1];
  expect(await recordEvent(admin, event(4, "red", { playerId: player }))).toMatchObject({ ok: true });
  expect(await recordEvent(admin, event(4, "sub", { playerId: player, relatedPlayerId: player }))).toMatchObject({ ok: true });
  expect(await recordEvent(admin, event(4, "goal", { playerId: player, relatedPlayerId: player }))).toMatchObject({ code: "invalid_event" });
});

it("records a coin toss", async () => {
  expect(await recordToss(admin, { winningOrder: [3, 1] })).toMatchObject({ ok: true });
  expect(await recordToss(admin, { winningOrder: [3, 3] })).toMatchObject({ code: "invalid_order" });
  expect((await loadTournament()).tosses).toEqual([{ winningOrder: [3, 1] }]);
});
