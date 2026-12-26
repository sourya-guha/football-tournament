import { describe, expect, it } from "vitest";
import { matchOutcome, matchScore } from "@/lib/tournament";
import { ev, goals, makeMatch } from "./tournament-fixtures";

const done = makeMatch({ status: "finished" }); // match 1: 4 v 5

describe("matchScore", () => {
  it("counts goals, penalties and own goals, not voided events, misses or other matches", () => {
    const events = [
      ...goals(1, 4, 2), ev(1, 5, "penalty_goal"), ev(1, 5, "own_goal"), ev(1, 4, "goal", { voided: true }),
      ev(1, 5, "penalty_miss"), ev(1, 5, "shot_on_target"), ev(2, 4, "goal"), ev(1, 6, "goal"),
    ];
    expect(matchScore(done, events)).toEqual({ home: 3, away: 1, shootoutHome: 0, shootoutAway: 0 });
  });
  it("keeps shootout kicks apart from goals", () => {
    const events = [ev(1, 4, "shootout_scored"), ev(1, 4, "shootout_missed"), ev(1, 5, "shootout_scored"), ev(1, 5, "shootout_scored")];
    expect(matchScore(done, events)).toEqual({ home: 0, away: 0, shootoutHome: 1, shootoutAway: 2 });
  });
  it("makes a walkover 3-0 whatever the events", () => {
    const events = [...goals(1, 4, 5), ev(1, 4, "shootout_scored")];
    expect(matchScore({ ...done, walkoverWinnerId: 5 }, events)).toEqual({ home: 0, away: 3, shootoutHome: 0, shootoutAway: 0 });
    expect(matchScore({ ...done, walkoverWinnerId: 4 }, [])).toMatchObject({ home: 3, away: 0 });
  });
  it("is 0-0 while teams are unknown", () => {
    expect(matchScore(makeMatch({ homeTeamId: null, awayTeamId: null }), goals(1, 4, 1))).toMatchObject({ home: 0, away: 0 });
  });
});

describe("matchOutcome", () => {
  it("names the winner only once finished", () => {
    expect(matchOutcome(done, goals(1, 5, 1))).toBe(5);
    expect(matchOutcome(done, goals(1, 4, 1))).toBe(4);
    expect(matchOutcome({ ...done, status: "second_half" }, goals(1, 5, 1))).toBeNull();
    expect(matchOutcome({ ...done, walkoverWinnerId: 5 }, goals(1, 4, 1))).toBe(5);
  });
  it("uses the shootout only for level knockouts", () => {
    const kicks = [ev(1, 5, "shootout_scored")];
    const knockout = { ...done, stage: "q1" as const };
    expect(matchOutcome(done, kicks)).toBeNull();
    expect(matchOutcome(knockout, kicks)).toBe(5);
    expect(matchOutcome(knockout, [])).toBeNull();
    expect(matchOutcome(knockout, [...kicks, ...goals(1, 4, 1)])).toBe(4);
  });
});
