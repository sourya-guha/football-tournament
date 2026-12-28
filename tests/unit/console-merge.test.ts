import { describe, expect, it } from "vitest";
import { alreadyDone, applyQueue, eventClock, shootout, undoTarget, type Merged } from "@/components/console/merge";
import type { PayloadByKind, QueueItem, QueueKind } from "@/lib/offline/queue";
import { matchScore, stageOf } from "@/lib/tournament";
import type { EventType, Match, MatchEvent } from "@/lib/types";

const T0 = Date.parse("2027-01-01T04:00:00Z");
const iso = (minutes: number) => new Date(T0 + minutes * 60_000).toISOString();
const match = (over: Partial<Match> = {}): Match => ({
  id: 1, stage: "group", homeTeamId: 4, awayTeamId: 5, status: "first_half", plannedAt: iso(0), delayMin: 0, breakBeforeMin: 0,
  breakLabel: null, halfLengthS: 780, h1StartedAt: iso(0), h1EndedAt: null, h2StartedAt: null, h2EndedAt: null, goldenStartedAt: null, goldenEndedAt: null, finishedAt: null,
  h1StoppageS: 0, h2StoppageS: 0, walkoverWinnerId: null, version: 1, ...over,
});
const event = (id: string, type: EventType, over: Partial<MatchEvent> = {}): MatchEvent => ({
  id, matchId: 1, teamId: 4, type, playerId: "p1", relatedPlayerId: null, half: 1, clockMs: 1000, occurredAt: iso(1), voided: false, ...over,
});
let seq = 0;
const item = <K extends QueueKind>(kind: K, payload: PayloadByKind[K], over: Partial<QueueItem> = {}) =>
  ({ id: `i${++seq}`, seq, matchId: 1, kind, payload, createdAt: iso(0), attempts: 0, state: "waiting", error: null, ...over }) as QueueItem;
const record = (id: string, type: EventType, over: Partial<MatchEvent> = {}, state: Partial<QueueItem> = {}) => {
  const { id: eventId, matchId, voided, ...fields } = event(id, type, over);
  return item("record_event", { eventId, ...fields }, { ...state, matchId: voided ? 0 : matchId });
};
const score = ({ match: m, events }: Merged) => { const s = matchScore(m, events); return [s.home, s.away]; };

describe("applyQueue", () => {
  it("shows unsent events, edits, undos and restores in order", () => {
    const items = [
      record("a", "goal"), record("b", "goal", { teamId: 5, clockMs: 500 }), item("void_event", { eventId: "b" }),
      item("edit_event", { eventId: "a", teamId: 4, type: "goal", playerId: "p1", relatedPlayerId: "p2", half: 1, clockMs: 1000 }),
      item("void_event", { eventId: "old" }), item("restore_event", { eventId: "old" }),
    ];
    const merged = applyQueue({ match: match(), events: [event("old", "foul", { clockMs: 100 })] }, items);
    expect(merged.events.map((e) => [e.id, e.voided, e.relatedPlayerId])).toEqual([["old", false, null], ["b", true, null], ["a", false, "p2"]]);
    expect(score(merged)).toEqual([1, 0]);
    expect([...merged.waiting].sort()).toEqual(["a", "b", "old"]);
  });

  it("does not double an event the server already has, or show refused ones and what depends on them", () => {
    const refused = record("r", "goal", {}, { state: "refused" });
    const merged = applyQueue({ match: match(), events: [event("a", "goal")] }, [record("a", "goal"), refused, item("edit_event", { eventId: "r", type: "goal" })]);
    expect(merged.events).toHaveLength(1);
    expect(score(merged)).toEqual([1, 0]);
  });

  it("ignores other matches", () => {
    expect(applyQueue({ match: match(), events: [] }, [record("x", "goal", {}, { matchId: 2 }), item("end_first_half", { expectedVersion: 1, occurredAt: iso(13) }, { matchId: 2 })])
      .match.status).toBe("first_half");
  });

  it("runs through half time, second half and full time offline, one version each", () => {
    const items = [
      item("set_stoppage", { expectedVersion: 1, half: 1, seconds: 120 }),
      item("end_first_half", { expectedVersion: 1, occurredAt: iso(14) }), item("start_second_half", { expectedVersion: 2, occurredAt: iso(16) }),
      record("g", "goal", { half: 2 }), item("end_second_half", { expectedVersion: 3, occurredAt: iso(30) }),
    ];
    const { match: m } = applyQueue({ match: match(), events: [] }, items);
    expect(m).toMatchObject({ status: "finished", version: 4, h1StoppageS: 120, h1EndedAt: iso(14), h2StartedAt: iso(16), h2EndedAt: iso(30), finishedAt: iso(30) });
  });

  it("gives a level knockout a Golden Period, and then penalties", () => {
    const knockout = match({ stage: "q1", status: "second_half", h2StartedAt: iso(16), version: 3 });
    const end = item("end_second_half", { expectedVersion: 3, occurredAt: iso(30) });
    expect(applyQueue({ match: knockout, events: [] }, [end]).match).toMatchObject({ status: "second_half", h2EndedAt: iso(30), finishedAt: null });
    expect(applyQueue({ match: knockout, events: [event("a", "goal")] }, [end]).match.status).toBe("finished");
    const start = item("start_golden", { expectedVersion: 4, occurredAt: iso(32) });
    const stop = item("end_golden", { expectedVersion: 5, occurredAt: iso(34) });
    const golden = (events: MatchEvent[], ...items: QueueItem[]) => applyQueue({ match: knockout, events }, items).match;
    expect(golden([], start)).toBe(knockout); // not before full time
    expect(golden([], end, stop).status).toBe("second_half"); // still level, so the period has to be played
    expect(stageOf(golden([], end, start))).toBe("golden");
    expect(golden([], end, start, stop)).toMatchObject({ status: "penalties", goldenEndedAt: iso(34), finishedAt: null, version: 6 });
    const goal = record("late", "goal", { half: 2, clockMs: 17 * 60_000 });
    expect(golden([], end, start, goal, stop)).toMatchObject({ status: "finished", finishedAt: iso(34) });
    // A goal added after full time settles it without the period.
    const settled = golden([], end, goal, { ...stop, payload: { expectedVersion: 4, occurredAt: iso(33) } } as QueueItem);
    expect(settled).toMatchObject({ status: "finished", finishedAt: iso(30), goldenStartedAt: null });
  });

  it("does not apply a clock change the server would refuse, unless the admin retried it", () => {
    const end = item("end_first_half", { expectedVersion: 1, occurredAt: iso(14) });
    const server = { match: match({ version: 3 }), events: [] };
    expect(applyQueue(server, [end]).match).toBe(server.match);
    expect(applyQueue(server, [end], new Map([[end.id, 3]])).match).toMatchObject({ status: "half_time", version: 4 });
  });

  it("does not count a change twice when the server has it but the answer was lost", () => {
    const end = item("end_first_half", { expectedVersion: 1, occurredAt: iso(14) }, { attempts: 1 });
    const server = match({ version: 2, status: "half_time", h1EndedAt: iso(14) });
    expect(applyQueue({ match: server, events: [] }, [end, item("start_second_half", { expectedVersion: 2, occurredAt: iso(16) })]).match)
      .toMatchObject({ status: "second_half", version: 3 });
  });
});

it("knows when another laptop was first", () => {
  expect(alreadyDone("end_first_half", "first_half")).toBe(false);
  expect(alreadyDone("end_first_half", "half_time")).toBe(true);
  expect(alreadyDone("end_second_half", "finished")).toBe(true);
});

it("names the state undo returns to", () => {
  expect(undoTarget(match({ status: "scheduled" }))).toBeNull();
  expect(undoTarget(match())).toBe("scheduled");
  const done = match({ status: "finished", h1EndedAt: iso(13), h2StartedAt: iso(15), h2EndedAt: iso(28), finishedAt: iso(28) });
  expect(undoTarget(done)).toBe("second_half");
  expect(undoTarget({ ...done, finishedAt: iso(33) })).toBe("penalties");
  const level = { ...done, stage: "q1", status: "second_half", finishedAt: null } as const;
  expect(undoTarget(level)).toBe("second_half");
  expect(undoTarget({ ...level, goldenStartedAt: iso(30) })).toBe("golden_wait");
  const after = { ...level, goldenStartedAt: iso(30), goldenEndedAt: iso(32) };
  expect(undoTarget({ ...after, status: "penalties" })).toBe("golden");
  expect(undoTarget({ ...after, status: "finished", finishedAt: iso(32) })).toBe("golden");
  expect(undoTarget({ ...after, status: "finished", finishedAt: iso(36) })).toBe("penalties");
  expect(undoTarget(match({ status: "finished", walkoverWinnerId: 4, h1StartedAt: null, finishedAt: iso(1) }))).toBe("scheduled");
});

it("shows event times like the clock", () => {
  expect(eventClock({ half: 1, clockMs: 552_900 }, match())).toBe("09:12");
  expect(eventClock({ half: 1, clockMs: 820_000 }, match())).toBe("13:00 +0:40");
  expect(eventClock({ half: 2, clockMs: 60_000 }, match())).toBe("14:00");
  expect(eventClock({ half: 2, clockMs: 864_000 }, match())).toBe("26:00 +1:24");
  const golden = match({ h2StartedAt: iso(16), goldenStartedAt: iso(32) });
  expect(eventClock({ half: 2, clockMs: 16 * 60_000 + 45_000 }, golden)).toBe("Golden 0:45");
});

describe("shootout", () => {
  const knockout = match({ stage: "final", status: "penalties" });
  /** "HX" style: capital scored, small missed. */
  const run = (kicks: string, first = 4) =>
    shootout(knockout, [...kicks].map((k, i) => event(`k${i}`, k === k.toUpperCase() ? "shootout_scored" : "shootout_missed", { teamId: k.toUpperCase() === "H" ? 4 : 5, clockMs: i })), first);
  it("alternates from whoever starts", () => {
    expect(run("", 5).next).toBe(5);
    expect(run("A", 4).next).toBe(4); // the first kick decides, not the setting
    expect(run("HA").next).toBe(4);
    expect(run("Ha")).toMatchObject({ leader: 4, decided: false, homeScore: 1, awayScore: 0 });
  });
  it("is decided when nobody can catch up", () => {
    expect(run("HaHa")).toMatchObject({ leader: 4, decided: true });
    expect(run("HaH").decided).toBe(false);
    expect(run("HAHAHA")).toMatchObject({ leader: null, decided: false });
    expect(run("HAHAHAH")).toMatchObject({ leader: 4, decided: false, next: 5 });
    expect(run("HAHAHAHa")).toMatchObject({ leader: 4, decided: true });
  });
});
