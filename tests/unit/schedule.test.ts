import { describe, expect, it } from "vitest";
import {
  CHANGEOVER_MIN, computeSchedule, HALF_TIME_MIN, STOPPAGE_ALLOWANCE_MIN,
} from "@/lib/tournament";
import type { Match } from "@/lib/types";
import { at, dayPlan, ms } from "./tournament-fixtures";

const PLAN = ["09:30", "10:05", "10:40", "11:15", "11:50", "12:25", "13:00", "14:20", "14:55", "15:50", "16:39", "17:38", "18:37"];
const ist = (iso: string) => new Date(Date.parse(iso) + 5.5 * 3_600_000).toISOString().slice(11, 16);
const times = (matches: Match[], now: string) => computeSchedule(matches, ms(now)).map((e) => ist(e.expectedAt));
const plan = (changes: Record<number, Partial<Match>> = {}) => dayPlan().map((m) => ({ ...m, ...changes[m.id] }));
const done = (start: string, end: string): Partial<Match> => ({ status: "finished", h1StartedAt: at(start), finishedAt: at(end) });
/** Matches 1 to 6, played on time. */
const MORNING = Object.fromEntries(PLAN.slice(0, 6).map((start, i) => [i + 1, done(start, PLAN[i + 1]!)]));

describe("computeSchedule", () => {
  it("has 35-minute slots, and 49-minute ones for knockouts", () => {
    const slot = (half: number) => half + HALF_TIME_MIN + half + STOPPAGE_ALLOWANCE_MIN + CHANGEOVER_MIN;
    expect([slot(13), slot(20)]).toEqual([35, 49]);
  });
  it("reproduces the planned day exactly when on time", () => {
    expect(times(plan(), "08:00")).toEqual(PLAN);
    expect(computeSchedule(plan(), ms("08:00")).every((e) => Date.parse(e.expectedAt) === Date.parse(e.plannedAt))).toBe(true);
    // The breaks are real constraints, not slack: one minute late moves everything.
    expect(times(plan({ 1: { delayMin: 1 } }), "08:00")).toEqual(
      ["09:31", "10:06", "10:41", "11:16", "11:51", "12:26", "13:01", "14:21", "14:56", "15:51", "16:40", "17:39", "18:38"]);
  });
  it("reports the real kickoff and moves every later match after a late one", () => {
    const late = plan({ 1: { status: "first_half", h1StartedAt: at("09:42") } });
    expect(times(late, "09:50")).toEqual(
      ["09:42", "10:17", "10:52", "11:27", "12:02", "12:37", "13:12", "14:32", "15:07", "16:02", "16:51", "17:50", "18:49"]);
  });
  it("moves later matches while an overdue one waits", () => {
    expect(times(plan(), "09:36").slice(0, 3)).toEqual(["09:36", "10:11", "10:46"]);
  });
  it("adds a delay to its own match and all later ones, on top of lateness", () => {
    expect(times(plan({ 3: { delayMin: 5 } }), "08:00").slice(0, 5)).toEqual(["09:30", "10:05", "10:45", "11:20", "11:55"]);
    const both = plan({ 1: done("09:40", "10:10"), 2: { delayMin: 5 }, 3: { delayMin: 5 } });
    expect(times(both, "10:12").slice(0, 4)).toEqual(["09:40", "10:20", "11:00", "11:35"]);
  });
  it("never goes earlier than the plan", () => {
    expect(times(plan({ 1: done("09:20", "09:45") }), "09:46").slice(0, 3)).toEqual(["09:20", "10:05", "10:40"]);
    expect(times(plan({ 8: { breakBeforeMin: 20 } }), "08:00")).toEqual(PLAN);
  });
  it("keeps breaks at full length when late, unless shortened", () => {
    const late = done("13:15", "13:45");
    expect(times(plan({ ...MORNING, 7: late }), "13:46").slice(7, 9)).toEqual(["14:35", "15:10"]);
    expect(times(plan({ ...MORNING, 7: late, 8: { breakBeforeMin: 35 } }), "13:46").slice(7, 9)).toEqual(["14:25", "15:00"]);
    expect(times(plan({ ...MORNING, 7: late, 8: { breakBeforeMin: 20 } }), "13:46").slice(7, 9)).toEqual(["14:20", "14:55"]);
    // A break also recovers time lost through the delay button.
    expect(times(plan({ 1: { delayMin: 20 }, 8: { breakBeforeMin: 25 } }), "08:00").slice(6, 9)).toEqual(["13:20", "14:20", "14:55"]);
  });
  it("uses each stage of a live match", () => {
    const next = (over: Partial<Match>, now: string) => times(plan({ 1: { h1StartedAt: at("09:30"), ...over } }), now)[1];
    expect(next({ status: "half_time", h1EndedAt: at("09:50") }, "09:51")).toBe("10:11");
    const second = { status: "second_half" as const, h1EndedAt: at("09:44"), h2StartedAt: at("09:56") };
    expect(next(second, "09:57")).toBe("10:15");
    expect(next({ ...second, h2StoppageS: 180 }, "09:57")).toBe("10:17");
    expect(next(second, "10:20")).toBe("10:25"); // overrunning
    expect(next({ ...second, status: "penalties", h2EndedAt: at("10:10") }, "10:11")).toBe("10:20");
    const level = { ...second, h2EndedAt: at("10:10") };
    expect(next(level, "10:11")).toBe("10:18"); // still waiting for the Golden Period
    expect(next({ ...level, goldenStartedAt: at("10:12") }, "10:13")).toBe("10:19");
  });
  it("returns to the plan after an undone start", () => {
    expect(times(plan({ 1: { status: "scheduled", h1StartedAt: null } }), "09:30")).toEqual(PLAN);
  });
  it("gives longer matches longer slots", () => {
    expect(times(plan({ 10: { halfLengthS: 1500 } }), "08:00").slice(9)).toEqual(["15:50", "16:49", "17:48", "18:47"]);
  });
  it("keeps the queue and the lunch break when a walkover is declared early", () => {
    const walkover: Partial<Match> = { status: "finished", walkoverWinnerId: 3, finishedAt: at("09:00") };
    const late = done("13:50", "14:20");
    // Match 7 ends 50 minutes late; 45 minutes of lunch still come before match 9.
    expect(times(plan({ ...MORNING, 7: late, 8: walkover }), "14:21").slice(8, 10)).toEqual(["15:10", "16:05"]);
    expect(times(plan({ 1: walkover }), "09:10")).toEqual(PLAN);
  });
  it("follows the real order when a later group match goes first", () => {
    const fifthFirst = plan({ 5: done("09:30", "10:00") });
    expect(times(fifthFirst, "10:01").slice(0, 7)).toEqual(["10:05", "10:40", "11:15", "11:50", "09:30", "12:25", "13:00"]);
    const live = plan({ 5: { status: "first_half", h1StartedAt: at("09:30") } });
    expect(times(live, "09:40").slice(0, 6)).toEqual(["10:05", "10:40", "11:15", "11:50", "09:30", "12:25"]);
  });
  it("does not add lunch again for a walkover the day has moved past", () => {
    const day = plan({ ...MORNING, 7: done("13:00", "13:30"), 8: { status: "finished", walkoverWinnerId: 3, finishedAt: at("09:00") }, 9: done("14:55", "15:25") });
    expect(times(day, "15:26")[9]).toBe("15:50");
  });
  it("accepts matches in any order", () => {
    expect(times(plan().reverse(), "08:00")).toEqual(PLAN);
  });
});
