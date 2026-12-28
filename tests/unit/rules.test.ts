import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PLAYING_RULES } from "@/components/teams/playing-rules";
import { RULES } from "@/components/teams/rules";
import { STARTERS } from "@/components/console/lineup";
import { KICKS_EACH } from "@/components/console/merge";
import {
  computeStandings, DRAW_POINTS, gamblePoints, GOLDEN_PERIOD_S, HALF_TIME_MIN, halfLengths, RED_CARD_MS, matchScore, RED_CARD_POINTS, resolveBracket, WALKOVER_GOALS, WIN_POINTS,
  YELLOW_CARD_POINTS,
} from "@/lib/tournament";
import type { GambleRecord } from "@/lib/types";
import { dayPlan, ev, goals, play, teams } from "./tournament-fixtures";

/* The Rules page says these numbers in words. Every one is compared with what the scoring really does. */

const section = (id: string) => {
  const s = RULES.find((r) => r.id === id)!;
  return [s.intro, ...s.lines, s.note].filter(Boolean).join("\n");
};
/** The number after a label, such as the 4 in "Win: 4 points." */
const number = (id: string, pattern: RegExp) => {
  const found = pattern.exec(section(id))?.[1];
  if (found === undefined) throw new Error(`"${id}" does not say ${pattern}`);
  return Number(found.replace("\u2212", "-"));
};
const migration = (file: string) => readFileSync(`supabase/migrations/${file}.sql`, "utf8");

it("states the format as it is played", () => {
  const plan = dayPlan();
  const group = plan.filter((m) => m.stage === "group");
  expect(number("format", /^(\d+) teams/m)).toBe(teams.length);
  expect(number("format", /in (\d+) groups/)).toBe(new Set(teams.map((t) => t.group)).size);
  expect(number("format", /groups of (\d+)/)).toBe(teams.filter((t) => t.group === "A").length);
  expect(number("format", /with (\d+) group matches/)).toBe(group.length);
  for (const t of teams) expect(group.filter((m) => m.homeTeamId === t.id || m.awayTeamId === t.id)).toHaveLength(number("format", /team plays (\d+)/));
  expect(number("players", /exactly (\d+) players/)).toBe(STARTERS);
});

it("states the match lengths the database uses", () => {
  const group = /half_length_s integer not null default (\d+)/.exec(migration("20261227000001_tables"))![1];
  const [, first, rest, second] = /Group matches: (\d+) minutes, a (\d+) minute break, (\d+) minutes/.exec(section("length"))!;
  expect([first, second].map((m) => Number(m) * 60)).toEqual([Number(group), Number(group)]);
  expect(Number(rest)).toBe(HALF_TIME_MIN);
  const said = [...section("length").matchAll(/(\d+) to (\d+) minutes a half/g)].map((m) => [Number(m[1]), Number(m[2])]);
  const ends = (stage: "q1" | "final") => [halfLengths(stage)[0], halfLengths(stage).at(-1)];
  expect(said).toEqual([ends("q1"), ends("final")]);
  // The knockouts start at the shortest.
  const starts = [...migration("20261229000019_knockout_lengths").matchAll(/\((\d+), (\d+), '/g)].map((m) => [Number(m[1]), Number(m[2])]);
  expect(starts).toEqual([[10, 900], [11, 900], [12, 900], [13, 1020]]);
  expect(starts.map(([, s]) => s! / 60)).toEqual([15, 15, 15, 17]);
});

it("says the same in the official playing rules", () => {
  const official = PLAYING_RULES.flatMap((s) => s.lines).join("\n");
  expect(official).toContain(`Each half lasts ${halfLengths("q1")[0]} to ${halfLengths("q1").at(-1)} minutes. In the Final, each half lasts ${halfLengths("final")[0]} to ${halfLengths("final").at(-1)}`);
  expect(official).toContain(`each half lasts ${halfLengths("group")[0]} minutes, with a ${HALF_TIME_MIN}-minute half-time break`);
  expect(official).toContain(`win +${WIN_POINTS}, draw +${DRAW_POINTS}, loss 0`);
  for (const text of [official, section("knockouts")]) expect(text).toContain(`${GOLDEN_PERIOD_S / 60}-minute Golden Period`);
  for (const text of [official, section("players")]) expect(text).toContain(`${RED_CARD_MS / 60_000} minutes`);
  expect(official).toContain(`${KICKS_EACH} for each team`);
  expect(section("knockouts")).toContain(`${KICKS_EACH} penalties each`);
});

it("states the points", () => {
  expect(number("points", /Win: (\d+)/)).toBe(WIN_POINTS);
  expect(number("points", /Draw: (\d+)/)).toBe(DRAW_POINTS);
  const rows = computeStandings({ teams, ...play({ 1: [1, 0] }), gambles: [], tosses: [] });
  expect(number("points", /Loss: (\d+)/)).toBe(rows.find((r) => r.teamId === 5)!.points);
});

describe("the gamble", () => {
  // Inter Mommy (team 4) plays matches 1, 3 and 6.
  const score = (results: Parameters<typeof play>[0], ...gambles: GambleRecord[]) => {
    const { matches, events } = play(results);
    return gamblePoints(4, matches, events, gambles).points;
  };
  const on1 = (openedPick: "win" | "loss"): GambleRecord => ({ matchId: 1, teamId: 4, openedPick });

  it("states what each result is worth", () => {
    expect(number("gamble", /Right: ([+\u2212]\d+)/)).toBe(score({ 1: [1, 0] }, on1("win")));
    expect(score({ 1: [0, 1] }, on1("loss"))).toBe(score({ 1: [1, 0] }, on1("win")));
    expect(number("gamble", /Wrong: ([+\u2212]\d+)/)).toBe(score({ 1: [0, 1] }, on1("win")));
    for (const pick of ["win", "loss"] as const) expect(number("gamble", /drawn: ([+\u2212]\d+)/)).toBe(score({ 1: [1, 1] }, on1(pick)));
    expect(number("gamble", /Never gambling: ([+\u2212]\d+)/)).toBe(score({ 1: [1, 0], 3: [1, 0], 6: [0, 1] }));
  });

  it("states what a walkover does", () => {
    const { matches, events } = play({ 1: [0, 0] });
    const walkover = matches.map((m) => (m.id === 1 ? { ...m, walkoverWinnerId: 4 } : m));
    expect(number("walkover", /score (\d+)/)).toBe(gamblePoints(4, walkover, events, [on1("win")]).points);
    expect(section("walkover")).toContain(`wins ${WALKOVER_GOALS}\u20130`);
    expect(matchScore(walkover[0]!, events)).toMatchObject({ home: WALKOVER_GOALS, away: 0 });
  });
});

describe("level on points", () => {
  const lines = RULES.find((r) => r.id === "level")!.lines;
  const order = (results: Parameters<typeof play>[0], extra: ReturnType<typeof ev>[] = []) => {
    const { matches, events } = play(results);
    return computeStandings({ teams, matches, events: [...events, ...extra], gambles: [], tosses: [] });
  };

  it("lists the steps in the order they are applied", () => {
    expect(lines.map((l) => l.split(/[ ,.:]/).slice(0, 2).join(" "))).toEqual(["The result", "Goal difference", "Goals scored", "Fewest card", "A coin"]);
    expect(number("level", /(\d+) for a yellow/)).toBe(YELLOW_CARD_POINTS);
    expect(number("level", /(\d+) for a red/)).toBe(RED_CARD_POINTS);
  });

  it("uses the result between them for exactly two teams, never three", () => {
    expect(section("level")).toMatch(/only when exactly 2 teams are level/);
    expect(section("level")).toMatch(/3 or more teams are level, the results between them are skipped/);
    const top = (results: Parameters<typeof play>[0]) => order(results).filter((r) => r.points === WIN_POINTS);
    // Inter Mommy (4) beat Gooners (5), who have the better goal difference.
    const two = top({ 1: [1, 0], 5: [0, 5] });
    expect(two.map((r) => r.teamId)).toEqual([4, 5]);
    expect(two[0]!.tieBreak).toBe("head_to_head");
    // Comeback 11 (6) join them: goal difference decides for all three.
    const three = top({ 1: [1, 0], 5: [0, 5], 3: [0, 1] });
    expect(three.map((r) => r.teamId)).toEqual([5, 4, 6]);
    expect(three[0]!.tieBreak).toBe("goal_difference");
  });

  it("separates by cards before a coin toss", () => {
    const rows = order({ 1: [1, 1] }, [ev(1, 4, "yellow")]);
    expect(rows[0]).toMatchObject({ teamId: 5, tieBreak: "cards" });
  });
});

it("states who meets whom in the knockouts, and that penalties settle one that stays level", () => {
  const labels = resolveBracket(null, [], []).matches.map((m) => `${m.homeLabel} v ${m.awayLabel}`.toLowerCase().replaceAll(" place", "").replaceAll("winner of eliminator", "winner of the eliminator"));
  const said = section("knockouts").toLowerCase().replaceAll("the loser", "loser").replaceAll("the winner", "winner");
  for (const label of labels) expect(said).toContain(label);
  expect(number("format", /top (\d+)/)).toBe(4);
  // Level after full time in a knockout: only the shootout decides.
  const final = dayPlan().map((m) => (m.id === 13 ? { ...m, homeTeamId: 1, awayTeamId: 2, status: "finished" as const } : m));
  const events = [...goals(13, 1, 1), ...goals(13, 2, 1), ev(13, 2, "shootout_scored")];
  expect(resolveBracket(null, final, events).championId).toBe(2);
});
