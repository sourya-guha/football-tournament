import type { Match, MatchEvent, OpenedGamble } from "@/lib/types";

/** Snapshot events carry names; plain events work too. */
export type RailEvent = MatchEvent & { playerName?: string | null; relatedPlayerName?: string | null };

/** Time played in the half now under way. Null when no clock is running. */
export type Elapsed = { half: 1 | 2; ms: number } | null;

export type Side = "home" | "away";

/**
 * Chips are placed by CSS as a share of the rail's width, so the server can draw it without measuring.
 * Lanes are worked out for the narrowest rail in each band. Chips only move apart as a rail widens,
 * so a layout that is clear at the narrowest width is clear across the band.
 */
export const BANDS = [280, 480, 760] as const;
export type PerBand = [number, number, number];

export const CHIP_GAP = 4;
/** Distance from a chip's left edge to the middle of its icon, which sits over the event's exact time. */
export const ICON_CENTRE = 13;

const RAIL_EVENTS = new Set<MatchEvent["type"]>(["goal", "penalty_goal", "own_goal", "penalty_miss", "yellow", "red"]);
const GOALS = new Set<MatchEvent["type"]>(["goal", "penalty_goal", "own_goal"]);

export const isGoal = (e: Pick<MatchEvent, "type">) => GOALS.has(e.type);

/** Own goals are stored against the scorer's team but belong to the side that gains. */
export function sideOf(event: Pick<MatchEvent, "type" | "teamId">, homeTeamId: number | null): Side {
  const isHome = event.teamId === homeTeamId;
  return isHome !== (event.type === "own_goal") ? "home" : "away";
}

export function byTime(a: MatchEvent, b: MatchEvent): number {
  return a.half - b.half || a.clockMs - b.clockMs || a.occurredAt.localeCompare(b.occurredAt);
}

export interface HalfScale {
  /** Regulation time. */
  regularMs: number;
  /** Regulation plus stoppage, as drawn. */
  totalMs: number;
}

/** A half is as long as the longest of: regulation plus announced stoppage, what was played, and its last event. */
export function halfScales(match: Match, events: MatchEvent[], elapsed: Elapsed): [HalfScale, HalfScale] {
  const regularMs = match.halfLengthS * 1000;
  const span = (from: string | null, to: string | null) => (from && to ? Date.parse(to) - Date.parse(from) : 0);
  const scale = (half: 1 | 2): HalfScale => ({
    regularMs,
    totalMs: Math.max(
      regularMs + (half === 1 ? match.h1StoppageS : match.h2StoppageS) * 1000,
      half === 1 ? span(match.h1StartedAt, match.h1EndedAt) : span(match.h2StartedAt, match.h2EndedAt),
      elapsed?.half === half ? elapsed.ms : 0,
      ...events.filter((e) => e.half === half && !e.voided && RAIL_EVENTS.has(e.type)).map((e) => e.clockMs),
    ),
  });
  return [scale(1), scale(2)];
}

export interface PlacedChip {
  event: RailEvent;
  side: Side;
  /** 0 to 1 along the event's own half. */
  at: number;
  lanes: PerBand;
  widths: PerBand;
}

export interface RailLayout {
  halves: [HalfScale, HalfScale];
  /** Share of the drawn time that belongs to the first half, 0 to 1. */
  split: number;
  chips: PlacedChip[];
  /** Lanes needed on each side, per band. */
  laneCount: Record<Side, PerBand>;
}

export function layoutRail(options: {
  match: Match;
  events: RailEvent[];
  elapsed: Elapsed;
  /** Width of the half-time gap in px, per band. */
  gaps: PerBand;
  chipWidth: (event: RailEvent, band: 0 | 1 | 2) => number;
}): RailLayout {
  const { match, events, elapsed, gaps, chipWidth } = options;
  const halves = halfScales(match, events, elapsed);
  const split = halves[0].totalMs / (halves[0].totalMs + halves[1].totalMs);
  const laneCount: Record<Side, PerBand> = { home: [0, 0, 0], away: [0, 0, 0] };

  const chips = events
    .filter((e) => !e.voided && RAIL_EVENTS.has(e.type))
    .sort(byTime)
    .map((event): PlacedChip => {
      const width = (band: 0 | 1 | 2) => chipWidth(event, band);
      return {
        event,
        side: sideOf(event, match.homeTeamId),
        at: Math.max(0, event.clockMs / halves[event.half - 1]!.totalMs),
        lanes: [0, 0, 0],
        widths: [width(0), width(1), width(2)],
      };
    });

  for (const band of [0, 1, 2] as const) {
    const timeline = BANDS[band] - gaps[band];
    // Right edge of the last chip in each lane; the halves cannot collide because chips stay inside their own.
    const lanes = new Map<string, number[]>();
    for (const chip of chips) {
      const half = chip.event.half;
      const key = `${chip.side}${half}`;
      const ends = lanes.get(key) ?? [];
      lanes.set(key, ends);
      const length = timeline * (half === 1 ? split : 1 - split);
      const width = chip.widths[band];
      const left = Math.max(0, Math.min(chip.at * length - ICON_CENTRE, length - width));
      let lane = ends.findIndex((end) => end + CHIP_GAP <= left);
      if (lane === -1) lane = ends.length;
      ends[lane] = left + width;
      chip.lanes[band] = lane;
      laneCount[chip.side][band] = Math.max(laneCount[chip.side][band], lane + 1);
    }
  }
  return { halves, split, chips, laneCount };
}

/** How much of each half has been played, 0 to 1 of its drawn length. */
export function playedShares(match: Match, halves: [HalfScale, HalfScale], elapsed: Elapsed): [number, number] {
  if (match.walkoverWinnerId !== null) return [0, 0];
  const share = (half: 1 | 2) => (elapsed?.half === half ? Math.min(1, elapsed.ms / halves[half - 1]!.totalMs) : 0);
  switch (match.status) {
    case "scheduled":
      return [0, 0];
    case "first_half":
      return [share(1), 0];
    case "half_time":
      return [1, 0];
    case "second_half":
      return [1, share(2)];
    case "penalties":
    case "finished":
      return [1, 1];
  }
}

export interface Seal {
  side: Side;
  pick: OpenedGamble["pick"];
  /** Known only at full time. */
  points: -1 | 0 | 1 | null;
}

export function gambleSeals(match: Match, events: MatchEvent[], gambles: OpenedGamble[]): Seal[] {
  const goals = { home: 0, away: 0 };
  for (const e of events) if (!e.voided && isGoal(e)) goals[sideOf(e, match.homeTeamId)]++;
  return gambles
    .filter((g) => g.matchId === match.id && (g.teamId === match.homeTeamId || g.teamId === match.awayTeamId))
    .map((g) => {
      const side: Side = g.teamId === match.homeTeamId ? "home" : "away";
      const lead = side === "home" ? goals.home - goals.away : goals.away - goals.home;
      const points = match.status !== "finished" ? null : match.walkoverWinnerId !== null ? 0 : lead !== 0 && lead > 0 === (g.pick === "win") ? 1 : -1;
      return { side, pick: g.pick, points };
    });
}
