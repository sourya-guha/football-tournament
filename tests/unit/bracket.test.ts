import { describe, expect, it } from "vitest";
import { computeStandings, resolveBracket } from "@/lib/tournament";
import type { Match, MatchEvent, StandingRow } from "@/lib/types";
import { ev, goals, play, teams } from "./tournament-fixtures";

// Order: 3, 1, 5, 4. Nobody gambled, so every team loses a point.
const group = play({ 1: [1, 0], 2: [0, 4], 3: [2, 0], 4: [0, 1], 5: [0, 1], 6: [3, 0], 7: [0, 1], 8: [5, 0], 9: [4, 0] });
const standings = computeStandings({ teams, ...group, gambles: [], tosses: [] });
const top = standings.slice(0, 4).map((r) => r.teamId);

type Change = Partial<Match>;
const run = (changes: Record<number, Change>, events: MatchEvent[] = [], rows: StandingRow[] | null = standings) => {
  const bracket = resolveBracket(rows, group.matches.map((m) => ({ ...m, ...changes[m.id] })), events);
  return { champion: bracket.championId, pairs: bracket.matches.map((m) => [m.homeTeamId, m.awayTeamId]), bracket };
};
const fin = (homeTeamId: number, awayTeamId: number, over: Change = {}): Change => ({ status: "finished", homeTeamId, awayTeamId, ...over });
const none = [null, null];

describe("resolveBracket", () => {
  it("starts from a clear top four", () => {
    expect(standings.slice(0, 4).map((r) => [r.teamId, r.points])).toEqual([[3, 11], [1, 7], [5, 7], [4, 7]]);
  });
  it("shows only labels until the group stage is over", () => {
    expect(run({ 9: { status: "second_half" } }).pairs).toEqual([none, none, none, none]);
    const { pairs, bracket } = run({}, [], null);
    expect(pairs).toEqual([none, none, none, none]);
    expect(bracket.matches.map((m) => [m.matchId, m.homeLabel, m.awayLabel])).toEqual([
      [10, "1st place", "2nd place"], [11, "3rd place", "4th place"],
      [12, "Loser of Qualifier 1", "Winner of Eliminator"], [13, "Winner of Qualifier 1", "Winner of Qualifier 2"],
    ]);
  });
  it("fills Qualifier 1 and the Eliminator from the final table", () => {
    expect(run({}).pairs).toEqual([[top[0], top[1]], [top[2], top[3]], none, none]);
  });
  it("leaves places empty while a toss is needed", () => {
    const tied = standings.map((r) => (r.position === 2 ? { ...r, tieBreak: "unresolved" as const } : r));
    expect(run({}, [], tied).pairs).toEqual([[top[0], null], [null, top[3]], none, none]);
  });
  it.each([
    // [Q1 winner, eliminator winner, Q2 winner, champion], teams 3 v 1 and 5 v 4
    [3, 4, 1, 3], [3, 4, 4, 4], [3, 5, 5, 3], [1, 5, 3, 3], [1, 4, 4, 1], [1, 5, 5, 5],
  ])("follows Q1 %i, Eliminator %i, Q2 %i, Final %i", (q1, elim, q2, champion) => {
    const q1Loser = q1 === 3 ? 1 : 3;
    const steps: [number, Change, number][] = [
      [10, fin(3, 1), q1], [11, fin(5, 4), elim], [12, fin(q1Loser, elim), q2], [13, fin(q1, q2), champion],
    ];
    const changes: Record<number, Change> = {};
    const events: MatchEvent[] = [];
    const seen = steps.map(([id, change, winner]) => {
      changes[id] = change;
      events.push(...goals(id, winner, 1));
      return run(changes, events);
    });
    expect(seen[0]!.pairs.slice(2)).toEqual([[q1Loser, null], [q1, null]]);
    expect(seen[1]!.pairs.slice(2)).toEqual([[q1Loser, elim], [q1, null]]);
    expect(seen[2]!.pairs.slice(2)).toEqual([[q1Loser, elim], [q1, q2]]);
    expect(seen.map((s) => s.champion)).toEqual([null, null, null, champion]);
  });
  it("settles level knockouts by shootout, and waits while it is on", () => {
    const events = [...goals(10, 3, 1), ...goals(10, 1, 1), ev(10, 3, "shootout_missed"), ev(10, 1, "shootout_scored")];
    expect(run({ 10: fin(3, 1, { status: "penalties" }) }, events).pairs.slice(2)).toEqual([none, none]);
    expect(run({ 10: fin(3, 1) }, events).pairs.slice(2)).toEqual([[3, null], [1, null]]);
  });
  it("advances the walkover winner, and forgets the result after an undo", () => {
    expect(run({ 11: fin(5, 4, { walkoverWinnerId: 5 }) }).pairs[2]).toEqual([null, 5]);
    expect(run({ 11: fin(5, 4, { status: "second_half" }) }, goals(11, 5, 1)).pairs[2]).toEqual([null, null]);
  });
  it("keeps the real teams of a started knockout if the table is corrected", () => {
    const { pairs } = run({ 10: fin(6, 2, { status: "first_half" }), 11: { homeTeamId: 6, awayTeamId: 2 } });
    expect(pairs.slice(0, 2)).toEqual([[6, 2], [5, 4]]);
  });
});
