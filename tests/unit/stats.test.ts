import { describe, expect, it } from "vitest";
import { leaders, onPitch, playerStats, teamStats } from "@/lib/tournament";
import type { LineupEntry, Match, MatchEvent } from "@/lib/types";
import { at, ev, makeMatch, ms } from "./tournament-fixtures";

const MIN = 60_000;
/** 4 v 5: halves of 14 and 13 minutes. */
const match = makeMatch({
  status: "finished", h1StartedAt: at("09:30"), h1EndedAt: at("09:44"),
  h2StartedAt: at("09:46"), h2EndedAt: at("09:59"), finishedAt: at("09:59"),
});
const lineups: LineupEntry[] = [4, 5].flatMap((teamId) =>
  [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({
    matchId: 1, teamId, playerId: `${teamId}-${n}`, isStarter: n <= 6, isKeeper: n === 1,
  })));
const sub = (half: 1 | 2, minute: number, off: string, on: string, over: Partial<MatchEvent> = {}) =>
  ev(1, 4, "sub", { half, clockMs: minute * MIN, playerId: off, relatedPlayerId: on, ...over });
const player = (events: MatchEvent[], id: string, m: Match = match, now = "12:00") =>
  playerStats(events, [m], lineups, ms(now)).find((p) => p.playerId === id)!;

describe("teamStats", () => {
  it("counts each event type for the right side", () => {
    const events = [
      ev(1, 4, "goal", { playerId: "4-1", relatedPlayerId: "4-2" }), ev(1, 4, "penalty_goal"), ev(1, 4, "penalty_miss"),
      ev(1, 4, "shot"), ev(1, 4, "shot_on_target"), ev(1, 4, "corner"), ev(1, 4, "offside"), ev(1, 4, "sub"),
      ev(1, 5, "own_goal"), ev(1, 5, "save"), ev(1, 5, "foul"), ev(1, 5, "yellow"), ev(1, 5, "red"),
      ev(1, 4, "goal", { voided: true }), ev(1, 4, "shootout_scored"), ev(2, 4, "goal"),
    ];
    expect(teamStats(match, events)).toEqual({
      home: { goals: 3, assists: 1, shots: 5, shotsOnTarget: 3, saves: 0, fouls: 0, yellows: 0, reds: 0, corners: 1, offsides: 1, ownGoals: 0, possessionPct: null },
      away: { goals: 0, assists: 0, shots: 0, shotsOnTarget: 0, saves: 1, fouls: 1, yellows: 1, reds: 1, corners: 0, offsides: 0, ownGoals: 1, possessionPct: null },
    });
  });
  it("shows only 3-0 for a walkover", () => {
    const { home, away } = teamStats({ ...match, walkoverWinnerId: 5 }, [ev(1, 4, "goal"), ev(1, 4, "red")]);
    expect(home).toMatchObject({ goals: 0, shots: 0, reds: 0 });
    expect(away.goals).toBe(3);
  });

  const ball = (teamId: number, half: 1 | 2, minute: number, over: Partial<MatchEvent> = {}) =>
    ev(1, teamId, "possession", { half, clockMs: minute * MIN, ...over });
  it("measures possession per half, up to the end of each", () => {
    // First half: home 0-4, away 4-14. Second: home 3-13; its first 3 minutes belong to nobody.
    const events = [ball(5, 1, 4), ball(4, 1, 0), ball(4, 2, 3), ball(5, 1, 1, { voided: true })];
    const { home, away } = teamStats(match, events);
    expect([home.possessionPct, away.possessionPct]).toEqual([58, 42]); // 14 of 24 minutes
  });
  it("counts possession up to now, or to the last event if now is not given", () => {
    const live = makeMatch({ status: "first_half", h1StartedAt: at("09:30") });
    const events = [ball(4, 1, 0), ball(5, 1, 2), ev(1, 4, "foul", { clockMs: 4 * MIN })];
    expect(teamStats(live, events, ms("09:38")).home.possessionPct).toBe(25);
    expect(teamStats(live, events).home.possessionPct).toBe(50);
    expect(teamStats(live, [ball(4, 1, 0)]).home.possessionPct).toBeNull();
  });
});

describe("playerStats", () => {
  it("totals a player over matches, ignoring voided events and shootout kicks", () => {
    const second = { ...match, id: 3, awayTeamId: 6 };
    const by = { playerId: "4-2" };
    const events = [
      ev(1, 4, "goal", { ...by, relatedPlayerId: "4-3" }), ev(3, 4, "penalty_goal", by), ev(3, 4, "own_goal", by),
      ev(3, 4, "shot", by), ev(3, 4, "yellow", by), ev(1, 4, "goal", { ...by, voided: true }), ev(1, 4, "shootout_scored", by),
    ];
    const all = playerStats(events, [match, second], lineups, ms("12:00"));
    expect(all.find((p) => p.playerId === "4-2")).toEqual({
      playerId: "4-2", teamId: 4, goals: 2, assists: 0, shots: 3, shotsOnTarget: 2, saves: 0, fouls: 0,
      yellows: 1, reds: 0, corners: 0, offsides: 0, ownGoals: 1, appearances: 1, minutesPlayed: 27,
    });
    expect(all.find((p) => p.playerId === "4-3")).toMatchObject({ goals: 0, assists: 1 });
    expect(all).toHaveLength(16);
  });
  it("gives starters the whole match without half time, and unused subs nothing", () => {
    expect(player([], "4-1")).toMatchObject({ minutesPlayed: 27, appearances: 1 });
    expect(player([], "4-7")).toMatchObject({ minutesPlayed: 0, appearances: 0 });
  });
  it("adds up rolling substitutions", () => {
    const events = [sub(1, 5, "4-2", "4-7"), sub(1, 10, "4-7", "4-2"), sub(2, 3, "4-2", "4-7")];
    expect(player(events, "4-2")).toMatchObject({ minutesPlayed: 12, appearances: 1 }); // 0-5, 10-14, then 3 more
    expect(player(events, "4-7")).toMatchObject({ minutesPlayed: 15, appearances: 1 }); // 5-10, then 10 more
    expect(player([sub(1, 5, "4-2", "4-7", { voided: true })], "4-2").minutesPlayed).toBe(27);
  });
  it("stops at a red card, until the player is brought back on", () => {
    const red = ev(1, 4, "red", { playerId: "4-2", clockMs: 4 * MIN });
    expect(player([red], "4-2")).toMatchObject({ minutesPlayed: 4, reds: 1 });
    // The first half has 14 minutes and the second 13: on again from minute 1 of the second.
    expect(player([red, sub(2, 1, "4-2", "4-2")], "4-2").minutesPlayed).toBe(16);
    expect(player([red, sub(2, 1, "4-2", "4-7")], "4-7").minutesPlayed).toBe(12);
    expect(player([red, sub(2, 1, "4-2", "4-7")], "4-2").minutesPlayed).toBe(4);
  });
  it("runs with the clock while live and pauses at half time", () => {
    const live = makeMatch({ status: "first_half", h1StartedAt: at("09:30") });
    expect(player([], "4-1", live, "09:37").minutesPlayed).toBe(7);
    const half: Match = { ...live, status: "half_time", h1EndedAt: at("09:44") };
    expect(player([], "4-1", half, "09:46").minutesPlayed).toBe(14);
    expect(player([], "4-1", { ...half, status: "second_half", h2StartedAt: at("09:46") }, "09:50").minutesPlayed).toBe(18);
  });
  it("counts nothing before kickoff, after an undone start, or in a walkover", () => {
    expect(player([], "4-1", makeMatch())).toMatchObject({ minutesPlayed: 0, appearances: 0 });
    expect(player([ev(1, 4, "goal", { playerId: "4-1" })], "4-1", { ...match, walkoverWinnerId: 5 })).toMatchObject({ goals: 0, minutesPlayed: 0, appearances: 0 });
  });
});

describe("leaders", () => {
  it("ranks without zeros, then by the second number, minutes and id", () => {
    const base = player([], "4-1");
    const p = (playerId: string, over: object) => ({ ...base, playerId, ...over });
    const result = leaders([
      p("a", { goals: 2, minutesPlayed: 30 }), p("b", { goals: 2, minutesPlayed: 20 }), p("c", { goals: 2, assists: 1, minutesPlayed: 50 }),
      p("d", { goals: 3 }), p("e", { yellows: 2 }), p("f", { reds: 1 }), p("g", { saves: 4 }),
    ]);
    const ids = (list: { playerId: string }[]) => list.map((s) => s.playerId).join("");
    expect([ids(result.goals), ids(result.assists), ids(result.saves), ids(result.cards)]).toEqual(["dcba", "c", "g", "fe"]);
  });
});

describe("onPitch", () => {
  it("starts with the six starters a side", () => {
    const { home, away } = onPitch(match, lineups, [], 0);
    expect(home).toEqual({ playerIds: ["4-1", "4-2", "4-3", "4-4", "4-5", "4-6"], suspended: [] });
    expect(away.playerIds).toHaveLength(6);
  });
  it("follows subs in clock order and red cards", () => {
    const events = [
      sub(2, 1, "4-7", "4-2"), sub(1, 5, "4-2", "4-7"), sub(2, 2, "4-3", "4-8"),
      ev(1, 4, "red", { playerId: "4-1", half: 2, clockMs: 4 * MIN }), ev(1, 5, "red", { playerId: "5-1", voided: true }),
    ];
    const { home, away } = onPitch(match, lineups, events, 0);
    expect([...home.playerIds].sort()).toEqual(["4-2", "4-4", "4-5", "4-6", "4-8"]);
    expect(home.suspended).toEqual([{ playerId: "4-1", leftMs: 60_000 }]); // 9 of the 10 minutes were left in the match
    expect(away.suspended).toEqual([]);
    expect(away.playerIds).toHaveLength(6);
  });
  it("keeps the place empty for 10 minutes of playing time, not counting half time, until someone fills it", () => {
    const red = ev(1, 4, "red", { playerId: "4-1", half: 1, clockMs: 8 * MIN });
    const live = { ...match, status: "second_half" as const, h2EndedAt: null, finishedAt: null };
    const now = (clock: string, ...more: MatchEvent[]) => onPitch(live, lineups, [red, ...more], ms(clock)).home;
    const played = Date.parse(live.h1EndedAt!) - Date.parse(live.h1StartedAt!) - 8 * MIN;
    const back = Date.parse(live.h2StartedAt!) + 10 * MIN - played;
    const at = (t: number, ...more: MatchEvent[]) => onPitch(live, lineups, [red, ...more], t).home;
    expect(now("09:47").suspended[0]!.leftMs).toBeGreaterThan(0);
    expect(at(back - 1000).suspended).toEqual([{ playerId: "4-1", leftMs: 1000 }]);
    expect(at(back).suspended).toEqual([{ playerId: "4-1", leftMs: 0 }]);
    const clockMs = back - Date.parse(live.h2StartedAt!);
    for (const comesOn of ["4-1", "4-7"]) {
      const side = at(back + 1000, { ...sub(2, 0, "4-1", comesOn), clockMs });
      expect(side.suspended).toEqual([]);
      expect(side.playerIds).toContain(comesOn);
      expect(side.playerIds).toHaveLength(6);
    }
  });
});
