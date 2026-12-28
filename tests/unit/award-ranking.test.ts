import { describe, expect, it } from "vitest";
import { awardFigures, rankForAward, savePct, type PlayerAward } from "@/lib/tournament";
import type { EventType, LineupEntry, MatchEvent, Position } from "@/lib/types";
import { at, ev, makeMatch, ms } from "./tournament-fixtures";

const MIN = 60_000;
/** 4 v 5: halves of 13 minutes. */
const match = makeMatch({
  status: "finished", h1StartedAt: at("09:30"), h1EndedAt: at("09:43"), h2StartedAt: at("09:45"), h2EndedAt: at("09:58"), finishedAt: at("09:58"),
});
const NUMBERS: Position[] = ["GK", "DEF", "DEF", "MID", "FWD", "FWD", "GK", "DEF"];
const players = [4, 5].flatMap((team) => NUMBERS.map((position, i) => ({ id: `${team}-${i + 1}`, position })));
const lineups: LineupEntry[] = [4, 5].flatMap((teamId) =>
  NUMBERS.map((_, i) => ({ matchId: 1, teamId, playerId: `${teamId}-${i + 1}`, isStarter: i < 6, isKeeper: i === 0 })));
const e = (type: EventType, team: number, n: number, minute: number, over: Partial<MatchEvent> = {}) =>
  ev(1, team, type, { playerId: `${team}-${n}`, half: 1, clockMs: minute * MIN, ...over });
const figures = (events: MatchEvent[], m = match) => awardFigures(players, [m], lineups, events, ms("12:00"));
const order = (award: PlayerAward, events: MatchEvent[]) =>
  rankForAward(award, figures(events).values()).map((r) => `${r.rank}:${r.playerId}`);

describe("awardFigures", () => {
  it("gives clean sheets to whoever was on, and none once a goal goes in", () => {
    const f = figures([e("goal", 4, 5, 3, { relatedPlayerId: "4-4" })]);
    expect(f.get("4-1")).toMatchObject({ cleanSheets: 1, conceded: 0, inGoal: { minutes: 26, cleanSheets: 1, letIn: 0 } });
    expect(f.get("5-1")).toMatchObject({ cleanSheets: 0, conceded: 1, inGoal: { letIn: 1 } });
    expect(f.get("4-2")!.inGoal).toBeNull();
    expect(f.get("4-8")).toMatchObject({ cleanSheets: 0, appearances: 0 });
  });

  it("counts only goals let in while on, and needs half the match for a clean sheet", () => {
    // Keeper 1 is off after 5 minutes with nothing let in. Keeper 7 plays 21 and lets one in.
    const f = figures([e("sub", 4, 1, 5, { relatedPlayerId: "4-7" }), e("goal", 5, 5, 8)]);
    expect(f.get("4-1")).toMatchObject({ cleanSheets: 0, conceded: 0, inGoal: { minutes: 5, cleanSheets: 0, letIn: 0 } });
    expect(f.get("4-7")!.inGoal).toEqual({ minutes: 21, cleanSheets: 0, letIn: 1 });
  });

  it("puts nobody in goal after the keeper's red card until someone takes the place", () => {
    const red = e("red", 4, 1, 2);
    const goal = e("goal", 5, 5, 4);
    const f = figures([red, goal, e("sub", 4, 1, 1, { half: 2, relatedPlayerId: "4-7" }), e("goal", 5, 5, 5, { half: 2 })]);
    expect(f.get("4-1")!.inGoal).toMatchObject({ minutes: 2, letIn: 0 });
    expect(f.get("4-7")!.inGoal).toMatchObject({ minutes: 12, letIn: 1 });
    expect(f.get("4-2")!.conceded).toBe(2);
  });

  it("gives no clean sheet before full time", () => {
    const live = { ...match, status: "second_half" as const, h2EndedAt: null, finishedAt: null };
    expect(figures([], live).get("4-1")).toMatchObject({ cleanSheets: 0, inGoal: { cleanSheets: 0 } });
  });

  it("works out the share of shots saved", () => {
    const f = figures([e("save", 5, 1, 1), e("save", 5, 1, 2), e("save", 5, 1, 3), e("goal", 4, 5, 4)]);
    expect(savePct(f.get("5-1")!)).toBe(75);
    expect(savePct(f.get("4-1")!)).toBeNull();
  });

  it("adds up the points as Fantasy Premier League does", () => {
    const f = figures([e("goal", 4, 5, 1, { relatedPlayerId: "4-4" }), e("goal", 4, 2, 2), e("goal", 4, 4, 3), e("yellow", 4, 6, 4), e("red", 5, 5, 12)]);
    // 1 for playing, then: forward's goal 4; defender's goal 6 and clean sheet 4; midfielder's assist 3, goal 5, clean sheet 1.
    expect(["4-5", "4-2", "4-4", "4-6", "5-5", "5-2"].map((id) => f.get(id)!.rating)).toEqual([5, 11, 10, 0, -2, 0]);
  });
});

describe("rankForAward", () => {
  it("Golden Boot: goals, then assists, then fewer minutes, and nobody without a goal", () => {
    const events = [
      e("goal", 4, 5, 1), e("goal", 4, 6, 2, { relatedPlayerId: "4-5" }), e("goal", 5, 5, 3), e("goal", 5, 6, 4), e("goal", 5, 6, 5),
      e("sub", 5, 5, 6, { relatedPlayerId: "5-8" }),
    ];
    expect(order("golden-boot", events)).toEqual(["1:5-6", "2:4-5", "3:5-5", "4:4-6"]);
  });

  it("Golden Glove: goalkeepers only, clean sheets before saves", () => {
    const saves = Array.from({ length: 9 }, (_, i) => e("save", 5, 1, i));
    expect(order("golden-glove", [...saves, e("goal", 4, 5, 10)])).toEqual(["1:4-1", "2:5-1"]);
    expect(order("golden-glove", [...saves, e("goal", 4, 5, 10), e("goal", 5, 5, 11)])).toEqual(["1:5-1", "2:4-1"]);
  });

  it("Best Defender: defenders only. Equal players share a place", () => {
    expect(order("defender", [e("goal", 4, 5, 1, { relatedPlayerId: "4-3" })])).toEqual(["1:4-3", "2:4-2", "3:5-2", "3:5-3"]);
  });

  it("Playmaker and the two best player awards", () => {
    const events = [e("goal", 4, 5, 1, { relatedPlayerId: "4-4" })];
    expect(order("playmaker", events)).toEqual(["1:4-4"]);
    expect(order("mvp", events)[0]).toMatch(/^1:4-/);
    expect(order("motm", [])).toHaveLength(12);
  });
});
