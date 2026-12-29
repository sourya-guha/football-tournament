import { describe, expect, it } from "vitest";
import { gamblePoints } from "@/lib/tournament";
import type { Match, Pick } from "@/lib/types";
import { play } from "./tournament-fixtures";

// Team 1 plays matches 4 (v 3), 6 (v 4) and 9 (v 2).
const score = (results: Record<number, [number, number]>, pick?: Pick | null, matchId = 4, change?: (m: Match) => Match) => {
  const { matches, events } = play(results);
  const gambles = pick === undefined ? [] : [{ teamId: 1, matchId, openedPick: pick }];
  return gamblePoints(1, change ? matches.map(change) : matches, events, gambles);
};
const walkover = (...ids: number[]) => (m: Match): Match =>
  ids.includes(m.id) ? { ...m, status: "finished", walkoverWinnerId: m.homeTeamId } : m;

describe("gamblePoints", () => {
  it.each([
    ["win", [1, 0], 1, "correct"], ["win", [0, 1], -1, "wrong"], ["loss", [0, 1], 1, "correct"],
    ["loss", [1, 0], -1, "wrong"], ["win", [1, 1], -1, "drawn"], ["loss", [0, 0], -1, "drawn"],
    [null, [1, 0], 0, "pending"], [null, [1, 1], 0, "pending"],
  ] as [Pick | null, [number, number], number, string][])("pick %s with result %j scores %i", (pick, result, points, status) => {
    expect(score({ 4: result }, pick)).toEqual({ points, status, matchId: 4 });
  });
  it("gives nothing until the match is finished", () => {
    expect(score({}, "win")).toEqual({ points: 0, status: "pending", matchId: 4 });
    expect(score({}, null, 4, (m) => ({ ...m, status: "second_half" }))).toMatchObject({ points: 0, status: "pending" });
  });
  it("voids a walkover, even unopened", () => {
    expect(score({}, null, 4, walkover(4))).toEqual({ points: 0, status: "void", matchId: 4 });
    expect(score({}, "loss", 4, walkover(4))).toMatchObject({ points: 0, status: "void" });
  });
  it("scores the replacement after a voided gamble", () => {
    const { matches, events } = play({ 6: [1, 0] });
    const gambles = [{ teamId: 1, matchId: 4, openedPick: null }, { teamId: 1, matchId: 6, openedPick: "win" as const }];
    expect(gamblePoints(1, matches.map(walkover(4)), events, gambles)).toEqual({ points: 1, status: "correct", matchId: 6 });
  });
  it("costs a point if none was placed in three matches", () => {
    expect(score({ 4: [1, 0], 6: [1, 0] })).toEqual({ points: 0, status: "none", matchId: null });
    expect(score({ 4: [1, 0], 6: [1, 0], 9: [1, 0] })).toEqual({ points: -1, status: "missed", matchId: null });
    // Voided in match 4 and never replaced, though 6 and 9 were played.
    expect(score({ 6: [1, 0], 9: [1, 0] }, null, 4, walkover(4))).toMatchObject({ points: -1, status: "missed" });
  });
  it("goes by the order played, not the match numbers", () => {
    const at = (time: string) => new Date(`2027-01-01T${time}:00+05:30`).toISOString();
    // Match 4 is left until last, and is then a walkover: there was no match left to gamble on again.
    const lateWalkover = (m: Match) => (m.id === 4 ? { ...walkover(4)(m), h1StartedAt: null, finishedAt: at("18:00") } : m);
    expect(score({ 6: [1, 0], 9: [1, 0] }, null, 4, lateWalkover)).toEqual({ points: 0, status: "void", matchId: 4 });
  });
  it("forgives a missing gamble when the last match was a walkover", () => {
    expect(score({ 4: [1, 0], 6: [1, 0] }, undefined, 4, walkover(9))).toEqual({ points: 0, status: "void", matchId: null });
    expect(score({ 4: [1, 0], 6: [1, 0] }, null, 9, walkover(9))).toEqual({ points: 0, status: "void", matchId: 9 });
  });
  it("ignores other teams' gambles", () => {
    const { matches, events } = play({ 4: [1, 0] });
    expect(gamblePoints(1, matches, events, [{ teamId: 3, matchId: 4, openedPick: "win" }])).toMatchObject({ points: 0, status: "none" });
  });
});
