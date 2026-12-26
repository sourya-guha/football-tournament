import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { loadTournament } from "@/lib/server/data";
import { editEvent, recordEvent, restoreEvent, voidEvent } from "@/lib/server/events";
import {
  confirmBracket, endFirstHalf, endSecondHalf, finishShootout, recordToss, setBreak, setDelay, setHalfLength, setLineup,
  setStoppage, setWalkover, startMatch, startSecondHalf, undoMatch,
} from "@/lib/server/matches";
import type { AppUser } from "@/lib/server/roles";
import type { EventType } from "@/lib/types";
import { resetDb, sql } from "../helpers/db";
import { addEvents, createLineups, createSquads, createUser, getMatch, playGroupStage, playMatch, type Squads } from "../helpers/factories";

let organizer: AppUser, second: AppUser, squads: Squads;
beforeEach(async () => {
  await resetDb();
  organizer = await createUser("organizer");
  second = await createUser("organizer", null, "organizer2");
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
      "09:30 INT-GOO group 0", "10:05 KHS-REV group 0", "10:40 INT-CB11 group 0", "11:15 NPO-REV group 0", "11:50 CB11-GOO group 0",
      "12:25 NPO-INT group 0", "13:00 KHS-GOO group 0", "14:20 REV-CB11 group 45", "14:55 NPO-KHS group 0",
      "15:50 ?-? q1 20", "16:25 ?-? eliminator 0", "17:10 ?-? q2 10", "17:55 ?-? final 10"]);
    expect(matches.every((m) => m.plannedAt.startsWith("2027-01-01") && m.halfLengthS === 780)).toBe(true);
  });
});

describe("line-ups and starting", () => {
  it("needs six starters with one keeper on both sides", async () => {
    const home = squads[4].playerIds, away = squads[5].playerIds;
    const line = (teamId: number, ids: typeof home, n = 6, keeper: string | null = ids[0]) =>
      setLineup(organizer, { matchId: 1, teamId, starters: ids.slice(0, n), keeperId: keeper, bench: ids.slice(n) });
    expect(await startMatch(organizer, await at(1))).toMatchObject({ code: "lineup_incomplete", teamIds: [4] });
    expect(await line(4, home)).toMatchObject({ ok: true });
    expect(await line(5, away, 5)).toMatchObject({ ok: true });
    expect(await startMatch(organizer, await at(1))).toMatchObject({ code: "lineup_incomplete", teamIds: [5] });
    expect(await line(5, away, 6, null)).toMatchObject({ ok: true });
    expect(await startMatch(organizer, await at(1))).toMatchObject({ code: "lineup_incomplete", teamIds: [5] });
    expect(await line(5, away)).toMatchObject({ ok: true });
    expect(await startMatch(organizer, await at(1))).toMatchObject({ ok: true, data: { status: "first_half", version: 1 } });
    expect(await line(5, away)).toMatchObject({ code: "match_not_scheduled" });
  });

  it("refuses impossible line-ups", async () => {
    const ids = squads[4].playerIds;
    const base = { matchId: 1, teamId: 4, keeperId: ids[0] };
    expect(await setLineup(organizer, { ...base, starters: [ids[0], ids[0]] })).toMatchObject({ code: "player_not_in_team" });
    expect(await setLineup(organizer, { ...base, starters: [ids[0], squads[5].playerIds[0]] })).toMatchObject({ code: "player_not_in_team" });
    expect(await setLineup(organizer, { ...base, starters: ids.slice(1, 7) })).toMatchObject({ code: "invalid_lineup" });
    expect(await setLineup(organizer, { ...base, teamId: 1, starters: [] , keeperId: null })).toMatchObject({ code: "team_not_in_match" });
  });

  it("lets only one of two simultaneous starts through", async () => {
    await createLineups(1);
    const results = await Promise.all([startMatch(organizer, { matchId: 1, expectedVersion: 0 }), startMatch(second, { matchId: 1, expectedVersion: 0 })]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toMatchObject({ code: "stale_version" });
  });

  it("allows one live match, even when two different ones start together", async () => {
    await createLineups(1);
    await createLineups(2);
    const results = await Promise.all([startMatch(organizer, { matchId: 1, expectedVersion: 0 }), startMatch(second, { matchId: 2, expectedVersion: 0 })]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toMatchObject({ code: "another_match_live" });
  });

  it("needs known teams", async () => {
    expect(await startMatch(organizer, await at(10))).toMatchObject({ code: "teams_unknown" });
  });
});

describe("playing a match", () => {
  it("goes through every state in order and refuses the wrong ones", async () => {
    await playMatch(1, "first_half", organizer);
    expect(await startSecondHalf(organizer, await at(1))).toMatchObject({ code: "match_not_half_time" });
    expect(await endSecondHalf(organizer, await at(1))).toMatchObject({ code: "match_not_second_half" });
    expect(await endFirstHalf(organizer, { matchId: 1, expectedVersion: 0 })).toMatchObject({ code: "stale_version" });
    expect(await endFirstHalf(organizer, await at(1))).toMatchObject({ ok: true, data: { status: "half_time" } });
    expect(await startSecondHalf(organizer, await at(1))).toMatchObject({ ok: true, data: { status: "second_half" } });
    const end = await endSecondHalf(organizer, await at(1));
    expect(end).toMatchObject({ ok: true, data: { status: "finished", version: 4 } });
    if (end.ok) expect(end.data.finishedAt).toBe(end.data.h2EndedAt);
    expect(await finishShootout(organizer, await at(1))).toMatchObject({ code: "match_not_penalties" });
  });

  it("uses the time a queued change happened, within reason", async () => {
    await playMatch(1, "first_half", organizer);
    await sql("update public.matches set h1_started_at = now() - interval '20 minutes' where id = 1");
    const occurredAt = new Date(Date.now() - 5 * 60_000).toISOString();
    const change = { matchId: 1, expectedVersion: 1, occurredAt };
    expect(await endFirstHalf(organizer, change)).toMatchObject({ ok: true, data: { h1EndedAt: occurredAt, version: 2 } });

    const early = await startSecondHalf(organizer, { matchId: 1, expectedVersion: 2, occurredAt: "2020-01-01T00:00:00Z" });
    expect(early).toMatchObject({ ok: true, data: { h2StartedAt: occurredAt } }); // never before the previous stamp
    const late = await endSecondHalf(organizer, { matchId: 1, expectedVersion: 3, occurredAt: "2099-01-01T00:00:00Z" });
    expect(late.ok && Date.parse(late.data.h2EndedAt!)).toBeLessThan(Date.now() + 5000); // never in the future
  });

  it("answers a repeated request with the current version, for every change that can be queued", async () => {
    await playGroupStage(organizer);
    await confirmBracket(organizer, { order: [1, 2, 3, 4] });
    await playMatch(10, "first_half", organizer);
    let version = (await getMatch(10)).version;
    const steps = [
      [endFirstHalf, "half_time"], [startSecondHalf, "second_half"], [endSecondHalf, "penalties"], [finishShootout, "finished"]] as const;
    const first = { matchId: 10, expectedVersion: version, requestId: randomUUID() };
    for (const [step, status] of steps) {
      if (status === "finished") await addEvents(10, 1, "shootout_scored", 1, organizer, 2);
      const request = status === "half_time" ? first : { matchId: 10, expectedVersion: version, requestId: randomUUID() };
      // The lost response and its retry may even overlap.
      for (const r of await Promise.all([step(organizer, request), step(organizer, request)])) {
        expect(r).toMatchObject({ ok: true, data: { status, version: version + 1 } });
      }
      version += 1;
      expect(await step(organizer, { ...request, requestId: randomUUID() })).toMatchObject({ code: "stale_version" });
    }
    expect(await endFirstHalf(second, first)).toMatchObject({ ok: true, data: { status: "finished", version } }); // much later
    expect(await startSecondHalf(organizer, first)).toMatchObject({ code: "request_id_conflict" });
    expect(await sql("select 1 from public.audit_log where target = 'match:10' and action <> 'set_lineup'")).toHaveLength(5);
  });

  it("repeats stoppage harmlessly, and lets a refused request be tried again", async () => {
    await playMatch(1, "first_half", organizer);
    const request = { matchId: 1, half: 1 as const, seconds: 60, requestId: randomUUID() };
    expect(await setStoppage(organizer, request)).toMatchObject({ ok: true, data: { h1StoppageS: 60, version: 1 } });
    await setStoppage(second, { ...request, seconds: 180, requestId: randomUUID() });
    const later = { matchId: 1, half: 2 as const, seconds: 60, requestId: randomUUID() };
    expect(await setStoppage(organizer, later)).toMatchObject({ code: "half_not_in_play" });
    await endFirstHalf(organizer, await at(1));
    expect(await setStoppage(organizer, request)).toMatchObject({ ok: true, data: { h1StoppageS: 180, version: 2 } });
    await startSecondHalf(organizer, await at(1));
    expect(await setStoppage(organizer, later)).toMatchObject({ ok: true, data: { h2StoppageS: 60, version: 3 } });
  });

  it("changes stoppage, delay, break and half length", async () => {
    expect(await setStoppage(organizer, { matchId: 1, half: 1, seconds: 60 })).toMatchObject({ code: "half_not_in_play" });
    expect(await setHalfLength(organizer, { matchId: 1, seconds: 600 })).toMatchObject({ ok: true, data: { halfLengthS: 600, version: 0 } });
    expect(await setDelay(organizer, { matchId: 2, minutes: 5 })).toMatchObject({ ok: true, data: { delayMin: 5 } });
    expect(await setBreak(organizer, { matchId: 8, minutes: 30, label: "Lunch" })).toMatchObject({ ok: true, data: { breakBeforeMin: 30, breakLabel: "Lunch" } });
    await playMatch(1, "first_half", organizer);
    expect(await setStoppage(organizer, { matchId: 1, half: 1, seconds: 120 })).toMatchObject({ ok: true, data: { h1StoppageS: 120, version: 1 } });
    expect(await setStoppage(organizer, { matchId: 1, half: 2, seconds: 60 })).toMatchObject({ code: "half_not_in_play" });
    expect(await setDelay(organizer, { matchId: 1, minutes: 5 })).toMatchObject({ code: "match_not_scheduled" });
  });

  it("walkovers finish a match and can be undone to where it was", async () => {
    expect(await setWalkover(organizer, { ...(await at(1)), winnerTeamId: 1 })).toMatchObject({ code: "team_not_in_match" });
    expect(await setWalkover(organizer, { ...(await at(1)), winnerTeamId: 5 })).toMatchObject({ ok: true, data: { status: "finished", walkoverWinnerId: 5 } });
    expect(await recordEvent(organizer, event(4, "goal"))).toMatchObject({ code: "match_not_started" });
    expect(await undoMatch(organizer, await at(1))).toMatchObject({ ok: true, data: { status: "scheduled", walkoverWinnerId: null, finishedAt: null } });
    await playMatch(1, "half_time", organizer);
    await setWalkover(organizer, { ...(await at(1)), winnerTeamId: 4 });
    expect(await undoMatch(organizer, await at(1))).toMatchObject({ ok: true, data: { status: "half_time" } });
  });

  it("undoes one state at a time and logs it", async () => {
    await playMatch(1, "finished", organizer, { home: 1 });
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      const r = await undoMatch(organizer, await at(1));
      if (r.ok) seen.push(r.data.status);
    }
    expect(seen).toEqual(["second_half", "half_time", "first_half", "scheduled"]);
    expect(await getMatch(1)).toMatchObject({ h1_started_at: null, h1_ended_at: null, h2_started_at: null, h2_ended_at: null, finished_at: null });
    expect(await undoMatch(organizer, await at(1))).toMatchObject({ code: "nothing_to_undo" });
    expect((await loadTournament()).events.every((e) => e.voided)).toBe(true); // nothing has happened in it now
    expect(await sql("select 1 from public.audit_log where action = 'undo_match_state'")).toHaveLength(4);
  });

  it("will not reopen a match while another is live", async () => {
    await playMatch(1, "finished", organizer);
    await playMatch(2, "first_half", organizer);
    expect(await undoMatch(organizer, await at(1))).toMatchObject({ code: "another_match_live" });
  });
});

describe("events", () => {
  beforeEach(async () => { await playMatch(1, "first_half", organizer); });

  it("recording twice stores once", async () => {
    const e = event(4, "goal", { playerId: squads[4].playerIds[5], relatedPlayerId: squads[4].playerIds[4] });
    const [a, b] = await Promise.all([recordEvent(organizer, e), recordEvent(organizer, e)]);
    expect(a).toMatchObject({ ok: true, data: { id: e.id, voided: false } });
    expect(b).toEqual(a);
    expect((await loadTournament()).events).toHaveLength(1);
    expect(await recordEvent(organizer, { ...e, matchId: 2 })).toMatchObject({ code: "event_id_conflict" });
    await voidEvent(organizer, { id: e.id });
    expect(await recordEvent(organizer, e)).toMatchObject({ ok: true, data: { voided: true } }); // a late retry does not undo the undo
  });

  it("repeated edits, voids and restores do not override what happened since", async () => {
    const { id, teamId, half, clockMs } = event(4, "goal");
    await recordEvent(organizer, event(4, "goal", { id }));
    const edit = { id, teamId, half, clockMs, type: "shot" as const, requestId: randomUUID() };
    const [undo, restore] = [{ id, requestId: randomUUID() }, { id, requestId: randomUUID() }];
    expect(await editEvent(organizer, edit)).toMatchObject({ ok: true, data: { type: "shot" } });
    await editEvent(second, { ...edit, type: "corner", requestId: randomUUID() });
    expect(await editEvent(organizer, edit)).toMatchObject({ ok: true, data: { type: "corner" } });
    expect(await voidEvent(organizer, undo)).toMatchObject({ ok: true, data: { voided: true } });
    expect(await editEvent(organizer, edit)).toMatchObject({ ok: true, data: { voided: true } });
    expect(await restoreEvent(organizer, restore)).toMatchObject({ ok: true, data: { voided: false } });
    expect(await voidEvent(organizer, undo)).toMatchObject({ ok: true, data: { voided: false } });
    await voidEvent(second, { id });
    expect(await restoreEvent(organizer, restore)).toMatchObject({ ok: true, data: { voided: true } });
    expect(await voidEvent(second, { id })).toMatchObject({ ok: true, data: { voided: true } }); // also without an id
  });

  it("checks team, players, half and shootout", async () => {
    const [p, q] = squads[4].playerIds;
    const code = async (e: Parameters<typeof recordEvent>[1]) => { const r = await recordEvent(organizer, e); return r.ok ? "ok" : r.code; };
    expect(await code(event(1, "goal"))).toBe("team_not_in_match");
    expect(await code(event(5, "goal", { playerId: p }))).toBe("player_not_in_team");
    expect(await code(event(4, "sub", { playerId: p }))).toBe("invalid_event");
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
    await recordEvent(organizer, e);
    await endFirstHalf(organizer, await at(1));
    await startSecondHalf(organizer, await at(1));
    await endSecondHalf(organizer, await at(1));
    const { id, teamId, half, clockMs } = e;
    expect(await editEvent(organizer, { id, teamId, half, clockMs, type: "own_goal" })).toMatchObject({ ok: true, data: { type: "own_goal" } });
    expect(await voidEvent(organizer, { id })).toMatchObject({ ok: true, data: { voided: true } });
    expect(await voidEvent(organizer, { id })).toMatchObject({ ok: true });
    expect(await editEvent(organizer, { id, teamId, half, clockMs, type: "goal" })).toMatchObject({ code: "event_voided" });
    expect(await restoreEvent(organizer, { id })).toMatchObject({ ok: true, data: { voided: false } });
    expect(await voidEvent(organizer, { id: randomUUID() })).toMatchObject({ code: "event_not_found" });
    const actions = await sql<{ action: string }>("select action from public.audit_log where target = $1 order by id", ["event:" + id]);
    expect(actions.map((a) => a.action)).toEqual(["record_event", "edit_event", "void_event", "restore_event"]);
  });
});

describe("knockouts", () => {
  beforeEach(async () => { await playGroupStage(organizer); });
  const teamsOf = async (id: number) => { const m = await getMatch(id); return [m.home_team_id, m.away_team_id]; };

  it("runs from the confirmed table to the final", async () => {
    expect(await confirmBracket(organizer, { order: [1, 1, 2, 3] })).toMatchObject({ code: "invalid_order" });
    expect(await confirmBracket(organizer, { order: [1, 2, 3, 4, 5, 6] })).toMatchObject({ ok: true, data: [{ homeTeamId: 1, awayTeamId: 2 }, { homeTeamId: 3, awayTeamId: 4 }] });

    // Qualifier 1: level, so penalties decide it.
    await playMatch(10, "penalties", organizer, { home: 1, away: 1 });
    expect(await finishShootout(organizer, await at(10))).toMatchObject({ code: "no_winner" });
    await addEvents(10, 2, "shootout_scored", 1, organizer, 2);
    expect(await finishShootout(organizer, await at(10))).toMatchObject({ ok: true, data: { status: "finished" } });
    expect([await teamsOf(12), await teamsOf(13)]).toEqual([[1, null], [2, null]]);

    // Undo returns to penalties and empties the next matches.
    expect(await undoMatch(organizer, await at(10))).toMatchObject({ ok: true, data: { status: "penalties" } });
    expect([await teamsOf(12), await teamsOf(13)]).toEqual([[null, null], [null, null]]);
    await finishShootout(organizer, await at(10));

    // Correcting a goal after full time moves the winner too; making it level without a shootout is refused.
    await playMatch(11, "finished", organizer, { home: 1 });
    expect(await teamsOf(12)).toEqual([1, 3]);
    await addEvents(11, 4, "goal", 1, organizer).then(() => { throw new Error("should be refused"); }, (e) => expect(e.message).toBe("no_winner"));
    const [goal] = (await loadTournament()).events.filter((e) => e.matchId === 11);
    if (!goal) throw new Error("no goal");
    expect(await editEvent(organizer, { id: goal.id, teamId: 4, type: "goal", half: 1, clockMs: 1000 })).toMatchObject({ ok: true });
    expect(await teamsOf(12)).toEqual([1, 4]);

    await playMatch(12, "first_half", organizer);
    expect(await undoMatch(organizer, await at(11))).toMatchObject({ ok: false });
    expect(await editEvent(organizer, { id: goal.id, teamId: 3, type: "goal", half: 1, clockMs: 1000 })).toMatchObject({ code: "later_match_started" });
    expect(await editEvent(organizer, { id: goal.id, teamId: 4, type: "penalty_goal", half: 1, clockMs: 1000 })).toMatchObject({ ok: true });
    expect(await setWalkover(organizer, { ...(await at(12)), winnerTeamId: 4 })).toMatchObject({ ok: true });
    expect(await undoMatch(organizer, await at(11))).toMatchObject({ code: "later_match_started" });
    expect(await teamsOf(13)).toEqual([2, 4]);
    await playMatch(13, "finished", organizer, { away: 2 });
    expect(await confirmBracket(organizer, { order: [2, 1, 3, 4] })).toMatchObject({ code: "later_match_started" });
  });

  it("reopening a group match clears the bracket until it is confirmed again", async () => {
    await confirmBracket(organizer, { order: [1, 2, 3, 4] });
    await createLineups(10);
    expect(await undoMatch(organizer, await at(9))).toMatchObject({ ok: true });
    expect([await teamsOf(10), await teamsOf(11)]).toEqual([[null, null], [null, null]]);
    expect(await sql("select 1 from public.lineups where match_id = 10")).toEqual([]);
    expect(await confirmBracket(organizer, { order: [1, 2, 3, 4] })).toMatchObject({ code: "group_stage_unfinished" });
  });

  it("undoing penalties discards the kicks", async () => {
    await confirmBracket(organizer, { order: [1, 2, 3, 4] });
    await playMatch(10, "penalties", organizer);
    await addEvents(10, 1, "shootout_scored", 2, organizer, 2);
    expect(await undoMatch(organizer, await at(10))).toMatchObject({ ok: true, data: { status: "second_half", h2EndedAt: null } });
    await endSecondHalf(organizer, await at(10));
    expect(await finishShootout(organizer, await at(10))).toMatchObject({ code: "no_winner" });
  });
});

it("records a coin toss", async () => {
  expect(await recordToss(organizer, { winningOrder: [3, 1] })).toMatchObject({ ok: true });
  expect(await recordToss(organizer, { winningOrder: [3, 3] })).toMatchObject({ code: "invalid_order" });
  expect((await loadTournament()).tosses).toEqual([{ winningOrder: [3, 1] }]);
});
