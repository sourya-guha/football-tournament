import { describe, expect, it } from "vitest";
import { computeStandings, unresolvedTies } from "@/lib/tournament";
import type { CoinToss, GambleRecord, Match, MatchEvent } from "@/lib/types";
import { dayPlan, ev, goals, play, teams } from "./tournament-fixtures";

// Fixtures: 1: 4v5, 2: 2v3, 3: 4v6, 4: 1v3, 5: 6v5, 6: 1v4, 7: 2v5, 8: 3v6, 9: 1v2.
const table = (
  data: { matches: Match[]; events: MatchEvent[] },
  extra: { events?: MatchEvent[]; gambles?: GambleRecord[]; tosses?: CoinToss[] } = {},
) =>
  computeStandings({
    teams, matches: data.matches, events: [...data.events, ...(extra.events ?? [])],
    gambles: extra.gambles ?? [], tosses: extra.tosses ?? [],
  });
const order = (rows: ReturnType<typeof table>) => rows.map((r) => r.teamId);
const row = (rows: ReturnType<typeof table>, id: number) => rows.find((r) => r.teamId === id)!;

describe("computeStandings", () => {
  it("lists all six teams before kickoff, unresolved and in a stable order", () => {
    const rows = table({ matches: dayPlan(), events: [] });
    expect(order(rows)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(rows.map((r) => r.position)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(rows.map((r) => r.tieBreak)).toEqual([...Array(5).fill("unresolved"), null]);
    expect(unresolvedTies(rows)).toEqual([[1, 2, 3, 4, 5, 6]]);
  });

  it("fills a row: 4 for a win, 2 for a draw, cards from group matches only", () => {
    const rows = table(play({ 4: [3, 1], 6: [2, 2] }), {
      events: [ev(4, 1, "yellow"), ev(6, 1, "red"), ev(6, 1, "yellow", { voided: true }), ev(10, 1, "red"), ev(9, 1, "red")],
      gambles: [{ teamId: 1, matchId: 4, openedPick: "win" }],
    });
    expect(row(rows, 1)).toEqual({
      position: 1, teamId: 1, played: 2, won: 1, drawn: 1, lost: 0, goalsFor: 5, goalsAgainst: 3, goalDifference: 2,
      cardPoints: 4, gamblePoints: 1, points: 7, tieBreak: null,
    });
    expect(row(rows, 3)).toMatchObject({ played: 1, lost: 1, points: 0, goalDifference: -2 });
  });

  it("ignores live matches and knockouts", () => {
    const { matches } = play({});
    const live = matches.map((m): Match => {
      if (m.id === 4) return { ...m, status: "second_half" };
      return m.id === 10 ? { ...m, status: "finished", homeTeamId: 1, awayTeamId: 2 } : m;
    });
    const rows = table({ matches: live, events: [...goals(4, 1, 2), ...goals(10, 1, 2)] });
    expect(rows.every((r) => r.played === 0 && r.points === 0 && r.goalsFor === 0)).toBe(true);
  });

  it("allows negative totals", () => {
    const rows = table(play({ 4: [0, 1] }), { gambles: [{ teamId: 1, matchId: 4, openedPick: "win" }] });
    expect(rows[5]).toMatchObject({ teamId: 1, points: -1, gamblePoints: -1 });
  });

  it("counts only 3-0 from a walkover", () => {
    const { matches } = play({});
    const walked = matches.map((m): Match => (m.id === 4 ? { ...m, status: "finished", walkoverWinnerId: 3 } : m));
    const rows = table({ matches: walked, events: [...goals(4, 1, 5), ev(4, 3, "red")] });
    expect(row(rows, 3)).toMatchObject({ won: 1, points: 4, goalsFor: 3, goalsAgainst: 0, cardPoints: 0 });
    expect(row(rows, 1)).toMatchObject({ lost: 1, goalsFor: 0, goalsAgainst: 3 });
  });

  describe("two teams level", () => {
    it("puts the head-to-head winner first despite worse goal difference", () => {
      // 1 beat 3 narrowly; 3 won big; 1 lost big to 4.
      const rows = table(play({ 4: [1, 0], 8: [5, 0], 6: [0, 4], 3: [2, 0] }));
      expect(order(rows).slice(0, 3)).toEqual([4, 1, 3]);
      expect(rows[1]).toMatchObject({ points: 4, goalDifference: -3, tieBreak: "head_to_head" });
      expect(rows[2]).toMatchObject({ points: 4, goalDifference: 4, tieBreak: null });
    });
    it("counts a walkover as a head-to-head win", () => {
      const { matches, events } = play({ 8: [5, 0] });
      const walked = matches.map((m): Match => (m.id === 4 ? { ...m, status: "finished", walkoverWinnerId: 1 } : m));
      expect(table({ matches: walked, events })[0]).toMatchObject({ teamId: 1, tieBreak: "head_to_head" });
    });
    it("falls through to goal difference when they have not met", () => {
      const rows = table(play({ 1: [1, 0], 2: [3, 0] }));
      expect(order(rows).slice(0, 2)).toEqual([2, 4]);
      expect(rows[0]!.tieBreak).toBe("goal_difference");
    });
    it("falls through when they drew", () => {
      // 1 and 3 drew, then 3 beat 6 by more than 1 beat 2.
      const rows = table(play({ 4: [1, 1], 8: [3, 0], 9: [1, 0] }));
      expect(rows[0]).toMatchObject({ teamId: 3, tieBreak: "goal_difference" });
      expect(rows[1]).toMatchObject({ teamId: 1, points: 6 });
    });
    it("then uses goals for, cards and the toss", () => {
      expect(table(play({ 1: [2, 1], 2: [3, 2] }))[0]).toMatchObject({ teamId: 2, tieBreak: "goals_for" });
      const level = play({ 1: [1, 0], 2: [1, 0] });
      const cards = [ev(2, 2, "red"), ev(1, 4, "yellow"), ev(1, 4, "yellow")];
      expect(table(level, { events: cards })[0]).toMatchObject({ teamId: 4, tieBreak: "cards" });
      expect(table(level)[0]).toMatchObject({ teamId: 2, tieBreak: "unresolved" });
      expect(table(level, { tosses: [{ winningOrder: [4, 2] }] })[0]).toMatchObject({ teamId: 4, tieBreak: "coin_toss" });
    });
    it("treats points as equal after gambles", () => {
      // Both won once and lost their gamble, so both have 3. Team 1 beat team 3.
      const level = table(play({ 4: [1, 0], 8: [1, 0] }), { gambles: [{ teamId: 1, matchId: 4, openedPick: "loss" }, { teamId: 3, matchId: 8, openedPick: "loss" }] });
      expect(level[0]).toMatchObject({ teamId: 1, points: 3, tieBreak: "head_to_head" });
    });
  });

  describe("three teams level", () => {
    it("uses goal difference in a cycle of wins", () => {
      // 1 beat 3, 3 beat 2, 2 beat 1.
      const cycle = table(play({ 4: [1, 0], 2: [0, 1], 9: [0, 3] }));
      expect(cycle.slice(0, 3).map((r) => [r.teamId, r.points, r.goalDifference, r.tieBreak])).toEqual([
        [2, 4, 2, "goal_difference"], [3, 4, 0, "goal_difference"], [1, 4, -2, null],
      ]);
    });
    it("skips head-to-head even when a later step leaves only two", () => {
      // Teams 1, 2, 3 and 6 have 4 points. Goal difference leaves 1 and 3 level, and 3 beat 1.
      const data = play({ 4: [0, 1], 6: [1, 0], 8: [0, 1], 7: [3, 0] });
      const rows = table(data);
      const four = rows.filter((r) => r.points === 4);
      expect(four.map((r) => r.teamId)).toEqual([2, 6, 1, 3]);
      expect(four.map((r) => r.tieBreak)).toEqual(["goal_difference", "goal_difference", "unresolved", null]);
      expect(unresolvedTies(rows)).toContainEqual([1, 3]);
      const tossed = table(data, { tosses: [{ winningOrder: [3, 1] }] });
      expect(order(tossed).slice(0, 4)).toEqual([2, 6, 3, 1]);
      expect(tossed[2]!.tieBreak).toBe("coin_toss");
      expect(unresolvedTies(tossed)).not.toContainEqual([1, 3]);
    });
    it("orders all three by one toss, and the latest toss wins", () => {
      const level = play({ 1: [1, 0], 2: [1, 0], 4: [1, 0] }); // 4, 2 and 1 all win 1-0
      expect(unresolvedTies(table(level))[0]).toEqual([1, 2, 4]);
      const tosses = [{ winningOrder: [1, 2, 4] }, { winningOrder: [4, 1, 2] }];
      expect(order(table(level, { tosses })).slice(0, 3)).toEqual([4, 1, 2]);
      // A toss that misses one of the tied teams does not apply.
      expect(table(level, { tosses: [{ winningOrder: [4, 1] }] })[0]).toMatchObject({ teamId: 1, tieBreak: "unresolved" });
    });
  });

  it("does not depend on input order", () => {
    const data = play({ 1: [1, 0], 2: [1, 0], 4: [1, 0], 5: [2, 2] });
    const reversed = computeStandings({
      teams: [...teams].reverse(), matches: [...data.matches].reverse(), events: [...data.events].reverse(), gambles: [], tosses: [],
    });
    expect(reversed).toEqual(table(data));
  });
});
