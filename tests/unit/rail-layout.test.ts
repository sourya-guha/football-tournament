import { describe, expect, it } from "vitest";
import { BANDS, CHIP_GAP, ICON_CENTRE, gambleSeals, halfScales, layoutRail, playedShares, sideOf, type PerBand, type RailLayout } from "@/components/rail/layout";
import { crowdedEvents, event, gambles, match } from "@/app/preview/sample";

const gaps: PerBand = [64, 88, 120];
const layout = (events = crowdedEvents, m = match(), width = 48) => layoutRail({ match: m, events, elapsed: null, gaps, chipWidth: () => width });

/** Mirrors the CSS clamp() in match-rail.module.css. */
function boxes(l: RailLayout, band: 0 | 1 | 2, railWidth: number) {
  const time = railWidth - gaps[band];
  return l.chips.map((c) => {
    const second = c.event.half - 1;
    const start = second * (l.split * time + gaps[band]);
    const length = time * (second ? 1 - l.split : l.split);
    const w = c.widths[band];
    const left = Math.max(start, Math.min(start + c.at * length - ICON_CENTRE, start + length - w));
    return { row: `${c.side}${c.lanes[band]}`, left, right: left + w, start, end: start + length };
  });
}

describe("rail layout", () => {
  it.each([
    [0, 280], [0, 328], [0, 479], [1, 480], [1, 759], [2, 760], [2, 1200],
  ] as const)("keeps crowded chips apart and inside their half, band %i at %ipx", (band, width) => {
    const all = boxes(layout(), band, width);
    for (const [i, a] of all.entries()) {
      expect(a.left).toBeGreaterThanOrEqual(a.start);
      expect(a.right).toBeLessThanOrEqual(a.end + 0.001);
      for (const b of all.slice(i + 1)) {
        if (a.row === b.row) expect(a.right + CHIP_GAP <= b.left + 0.001 || b.right + CHIP_GAP <= a.left + 0.001).toBe(true);
      }
    }
    expect(all).toHaveLength(crowdedEvents.length);
    expect(BANDS[band]).toBeLessThanOrEqual(width);
  });

  it("stacks events at the same instant and uses one lane when there is room", () => {
    const same = [event("goal", 4, 1, "5:00"), event("yellow", 4, 1, "5:00"), event("red", 4, 1, "5:00")];
    expect(layout(same).chips.map((c) => c.lanes[0])).toEqual([0, 1, 2]);
    expect(layout(same).laneCount.away).toEqual([0, 0, 0]);
    const spread = [event("goal", 4, 1, "1:00"), event("goal", 4, 1, "12:00"), event("goal", 4, 2, "0:10")];
    expect(layout(spread).laneCount.home).toEqual([1, 1, 1]);
  });

  it("ignores voided events and ones that are not on the rail", () => {
    const events = [{ ...event("goal", 4, 1, "5:00"), voided: true }, event("shot", 4, 1, "6:00"), event("shootout_scored", 4, 2, "14:00")];
    expect(layout(events).chips).toEqual([]);
  });

  it("puts an own goal on the side that gains", () => {
    expect(sideOf(event("own_goal", 5, 1, "1:00"), 4)).toBe("home");
    expect(sideOf(event("goal", 5, 1, "1:00"), 4)).toBe("away");
  });

  it("extends a half for stoppage, an overrunning clock or a late event", () => {
    const total = (...args: Parameters<typeof halfScales>) => halfScales(...args).map((h) => h.totalMs / 60_000);
    expect(total(match(), [], null)).toEqual([13, 13]);
    expect(total(match({ h1StoppageS: 120 }), [], null)).toEqual([15, 13]);
    expect(total(match(), [], { half: 2, ms: 14 * 60_000 })).toEqual([13, 14]);
    expect(total(match(), [event("goal", 4, 1, "16:00")], null)).toEqual([16, 13]);
  });

  it("reports how much has been played", () => {
    const half = { half: 2, ms: 390_000 } as const;
    const scales = halfScales(match(), [], null);
    expect(playedShares(match(), scales, null)).toEqual([0, 0]);
    expect(playedShares(match({ status: "half_time" }), scales, null)).toEqual([1, 0]);
    expect(playedShares(match({ status: "second_half" }), scales, half)).toEqual([1, 0.5]);
    expect(playedShares(match({ status: "finished" }), scales, null)).toEqual([1, 1]);
    expect(playedShares(match({ status: "finished", walkoverWinnerId: 4 }), scales, null)).toEqual([0, 0]);
  });
});

describe("gamble seals", () => {
  const win = [event("goal", 4, 1, "5:00")];
  const points = (status: "half_time" | "finished", events = win, walkoverWinnerId: number | null = null) =>
    gambleSeals(match({ status, walkoverWinnerId }), events, gambles).map((s) => s.points);

  it("shows points only at full time", () => {
    expect(points("half_time")).toEqual([null, null]);
    expect(points("finished")).toEqual([1, -1]);
  });
  it("takes a point for a draw, whatever the pick, and gives 0 for a walkover", () => {
    expect(points("finished", [])).toEqual([-1, -1]);
    expect(points("finished", win, 4)).toEqual([0, 0]);
  });
});
