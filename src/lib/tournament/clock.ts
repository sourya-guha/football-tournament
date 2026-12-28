import type { Match, MatchEvent, MatchStatus } from "../types";

/** The playing rules: a level knockout has this much more before penalties. */
export const GOLDEN_PERIOD_S = 120;

/** `golden_wait`: level at full time, and the Golden Period has not started. */
export type MatchStage = MatchStatus | "golden_wait" | "golden";

export function stageOf(match: Pick<Match, "status" | "h2EndedAt" | "goldenStartedAt">): MatchStage {
  if (match.status !== "second_half" || !match.h2EndedAt) return match.status;
  return !match.goldenStartedAt ? "golden_wait" : "golden";
}

/** Milliseconds into the second half at which the Golden Period began. Events from then on belong to it. */
export function goldenFromMs(match: Pick<Match, "h2StartedAt" | "goldenStartedAt">): number {
  return match.goldenStartedAt && match.h2StartedAt ? Date.parse(match.goldenStartedAt) - Date.parse(match.h2StartedAt) : Infinity;
}

/** How long the Golden Period has lasted. 0 without one. */
export function goldenElapsedMs(match: Match, nowMs: number): number {
  if (!match.goldenStartedAt) return 0;
  const end = match.goldenEndedAt ? Date.parse(match.goldenEndedAt) : stageOf(match) === "golden" ? nowMs : Date.parse(match.goldenStartedAt);
  return Math.max(0, end - Date.parse(match.goldenStartedAt));
}

export interface MatchClock {
  phase: MatchStage;
  /** Between halves this is 1; after the match, the last half played. */
  half: 1 | 2;
  /** Time into `half`, including stoppage and the Golden Period. */
  elapsedMs: number;
  /** "09:41", then "13:00 +1:24" in stoppage. The second half starts at 13:00, and the Golden Period at 0:00. */
  displayMinute: string;
  /** Stoppage the referee announced for `half`. */
  stoppageAnnouncedS: number;
  isRunning: boolean;
}

/** How long a half has lasted so far, or lasted in full. 0 if it never started. */
export function halfElapsedMs(match: Match, half: 1 | 2, nowMs: number): number {
  const start = half === 1 ? match.h1StartedAt : match.h2StartedAt;
  if (start === null) return 0;
  const end = half === 1 ? match.h1EndedAt : match.h2EndedAt;
  const running = match.status === (half === 1 ? "first_half" : "second_half") && end === null;
  if (running) return Math.max(0, nowMs - Date.parse(start));
  return end === null ? match.halfLengthS * 1000 : Math.max(0, Date.parse(end) - Date.parse(start));
}

const mmss = (totalS: number, minuteDigits: number) =>
  `${String(Math.floor(totalS / 60)).padStart(minuteDigits, "0")}:${String(totalS % 60).padStart(2, "0")}`;

export function matchClock(match: Match, nowMs: number): MatchClock {
  const phase = stageOf(match);
  if (phase === "golden") {
    const goldenS = Math.floor(goldenElapsedMs(match, nowMs) / 1000);
    const over = goldenS - GOLDEN_PERIOD_S;
    return {
      phase, half: 2, elapsedMs: goldenFromMs(match) + goldenElapsedMs(match, nowMs),
      displayMinute: over > 0 ? `${mmss(GOLDEN_PERIOD_S, 1)} +${mmss(over, 1)}` : mmss(goldenS, 1),
      stoppageAnnouncedS: 0, isRunning: true,
    };
  }
  const afterFirst = phase === "second_half" || phase === "golden_wait" || phase === "penalties" || phase === "finished";
  const half = afterFirst && match.h2StartedAt !== null ? 2 : 1;
  const elapsedMs = phase === "scheduled" ? 0 : halfElapsedMs(match, half, nowMs);

  const elapsedS = Math.floor(elapsedMs / 1000);
  const overS = elapsedS - match.halfLengthS;
  const beforeS = half === 2 ? match.halfLengthS : 0;
  const regular = mmss(beforeS + Math.min(elapsedS, match.halfLengthS), 2);

  return {
    phase,
    half,
    elapsedMs,
    displayMinute: overS > 0 ? `${regular} +${mmss(overS, 1)}` : regular,
    stoppageAnnouncedS: half === 1 ? match.h1StoppageS : match.h2StoppageS,
    isRunning:
      (phase === "first_half" && match.h1StartedAt !== null) || (phase === "second_half" && match.h2StartedAt !== null),
  };
}

/** Football minutes, where the first minute is 1: "4'", "13+2'", "19'". In the Golden Period: "GP 1'". */
export function formatEventMinute(event: MatchEvent, match: Match): string {
  const golden = event.half === 2 ? event.clockMs - goldenFromMs(match) : -1;
  if (golden >= 0) return `GP ${Math.floor(golden / 60_000) + 1}'`;
  const clockS = Math.max(0, Math.floor(event.clockMs / 1000));
  const overS = clockS - match.halfLengthS;
  if (overS >= 0) {
    return `${Math.ceil((match.halfLengthS * event.half) / 60)}+${Math.floor(overS / 60) + 1}'`;
  }
  const beforeS = event.half === 2 ? match.halfLengthS : 0;
  return `${Math.floor((beforeS + clockS) / 60) + 1}'`;
}

export interface ServerTimeSample {
  /** The server's time as sent in a response. */
  serverNow: string;
  /** Date.now() on this device when that response arrived. */
  receivedAtMs: number;
}

/**
 * Milliseconds to add to Date.now() to get server time. Network delay and caching only ever make a
 * response look too old, so the largest offset among recent samples is the closest to the truth.
 */
export function estimateServerOffset(samples: ServerTimeSample[]): number {
  if (samples.length === 0) return 0;
  return Math.max(...samples.map((s) => Date.parse(s.serverNow) - s.receivedAtMs));
}
