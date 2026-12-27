import { describe, expect, it } from "vitest";
import { estimateServerOffset, formatEventMinute, matchClock } from "@/lib/tournament";
import { at, ev, makeMatch, ms } from "./tournament-fixtures";

const first = makeMatch({ status: "first_half", h1StartedAt: at("09:30"), h1StoppageS: 120 });
const half = makeMatch({ ...first, status: "half_time", h1EndedAt: at("09:44:24") });
const second = makeMatch({ ...half, status: "second_half", h2StartedAt: at("09:47"), h2StoppageS: 60 });
const finished = makeMatch({ ...second, status: "finished", h2EndedAt: at("10:00:30"), finishedAt: at("10:00:30") });

describe("matchClock", () => {
  it("is still before kickoff", () => {
    expect(matchClock(makeMatch(), ms("09:40"))).toEqual({
      phase: "scheduled", half: 1, elapsedMs: 0, displayMinute: "00:00", stoppageAnnouncedS: 0, isRunning: false,
    });
  });
  it("runs from the start stamp, so a refresh mid-half changes nothing", () => {
    expect(matchClock(first, ms("09:39:41"))).toEqual({
      phase: "first_half", half: 1, elapsedMs: 581_000, displayMinute: "09:41", stoppageAnnouncedS: 120, isRunning: true,
    });
  });
  it.each([["09:42:59", "12:59"], ["09:43", "13:00"], ["09:43:01", "13:00 +0:01"], ["09:44:24", "13:00 +1:24"], ["09:54:05", "13:00 +11:05"]])(
    "first half at %s shows %s", (now, label) => expect(matchClock(first, ms(now)).displayMinute).toBe(label));
  it.each([["09:47", "13:00"], ["09:48:05", "14:05"], ["10:00", "26:00"], ["10:00:30", "26:00 +0:30"]])(
    "second half at %s shows %s", (now, label) => expect(matchClock(second, ms(now)).displayMinute).toBe(label));
  it("freezes at half time, in penalties and at the end", () => {
    expect(matchClock(half, ms("09:46"))).toMatchObject({ half: 1, displayMinute: "13:00 +1:24", isRunning: false });
    expect(matchClock({ ...finished, status: "penalties", finishedAt: null }, ms("10:05"))).toMatchObject({ phase: "penalties", half: 2, displayMinute: "26:00 +0:30", isRunning: false });
    expect(matchClock(finished, ms("12:00"))).toMatchObject({ half: 2, elapsedMs: 810_000, stoppageAnnouncedS: 60, isRunning: false });
  });
  it("continues after an undo as if the change never happened", () => {
    expect(matchClock({ ...half, status: "first_half", h1EndedAt: null }, ms("09:45"))).toEqual(matchClock(first, ms("09:45")));
    expect(matchClock({ ...second, status: "half_time", h2StartedAt: null }, ms("09:50")).displayMinute).toBe("13:00 +1:24");
    expect(matchClock({ ...first, status: "scheduled", h1StartedAt: null }, ms("09:50")).elapsedMs).toBe(0);
  });
  it("runs to 20:00 and 40:00 in a knockout", () => {
    const q1 = { ...first, halfLengthS: 1200 };
    expect(matchClock(q1, ms("09:49:59")).displayMinute).toBe("19:59");
    expect(matchClock(q1, ms("09:51:05")).displayMinute).toBe("20:00 +1:05");
    expect(matchClock({ ...second, halfLengthS: 1200 }, ms("10:07:30")).displayMinute).toBe("40:00 +0:30");
    expect(formatEventMinute(ev(1, 4, "goal", { half: 2, clockMs: 0 }), makeMatch({ halfLengthS: 1200 }))).toBe("21'");
  });
  it("copes with a slow device clock, other half lengths and walkovers", () => {
    expect(matchClock(first, ms("09:29:58")).displayMinute).toBe("00:00");
    expect(matchClock({ ...second, halfLengthS: 600 }, ms("09:57:05")).displayMinute).toBe("20:00 +0:05");
    expect(matchClock(makeMatch({ status: "finished", walkoverWinnerId: 4 }), ms("10:00"))).toMatchObject({ half: 1, displayMinute: "00:00", isRunning: false });
  });
});

describe("formatEventMinute", () => {
  it.each([
    [1, "00:00", "1'"], [1, "03:59", "4'"], [1, "12:59", "13'"], [1, "13:00", "13+1'"], [1, "14:24", "13+2'"],
    [2, "00:00", "14'"], [2, "05:30", "19'"], [2, "12:59", "26'"], [2, "13:30", "26+1'"],
  ] as const)("half %i at %s is %s", (h, clock, label) => {
    const [m = 0, s = 0] = clock.split(":").map(Number);
    expect(formatEventMinute(ev(1, 4, "goal", { half: h, clockMs: (m * 60 + s) * 1000 }), makeMatch())).toBe(label);
  });
});

describe("estimateServerOffset", () => {
  it("trusts the freshest-looking sample", () => {
    const serverNow = at("10:00");
    const base = ms("10:00");
    expect(estimateServerOffset([])).toBe(0);
    // Device is 60 s slow; the second response was cached for 4 s.
    expect(estimateServerOffset([{ serverNow, receivedAtMs: base - 59_900 }, { serverNow, receivedAtMs: base - 56_000 }])).toBe(59_900);
    expect(estimateServerOffset([{ serverNow, receivedAtMs: base + 30_000 }])).toBe(-30_000);
  });
});
