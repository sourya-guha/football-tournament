import type { Match, MatchEvent, MatchStatus } from "../types";

export interface MatchClock {
  phase: MatchStatus;
  /** Between halves this is 1; after the match, the last half played. */
  half: 1 | 2;
  /** Time into `half`, including stoppage. */
  elapsedMs: number;
  /** "09:41", then "13:00 +1:24" in stoppage. The second half starts at 13:00. */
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
  const running = match.status === (half === 1 ? "first_half" : "second_half");
  if (running) return Math.max(0, nowMs - Date.parse(start));
  return end === null ? match.halfLengthS * 1000 : Math.max(0, Date.parse(end) - Date.parse(start));
}

const mmss = (totalS: number, minuteDigits: number) =>
  `${String(Math.floor(totalS / 60)).padStart(minuteDigits, "0")}:${String(totalS % 60).padStart(2, "0")}`;

export function matchClock(match: Match, nowMs: number): MatchClock {
  const phase = match.status;
  const afterFirst = phase === "second_half" || phase === "penalties" || phase === "finished";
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

/** Football minutes, where the first minute is 1: "4'", "13+2'", "19'". */
export function formatEventMinute(event: MatchEvent, match: Match): string {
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
