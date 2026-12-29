import type { Match, ScheduleEntry } from "../types";
import { GOLDEN_PERIOD_S, stageOf } from "./clock";

const MINUTE = 60_000;

/** A 13-minute-half match fills a 35-minute slot: 13 + 2 + 13 play, 2 stoppage, 5 changeover. With 15-minute halves it is 39. */
export const HALF_TIME_MIN = 2;
export const STOPPAGE_ALLOWANCE_MIN = 2;
export const CHANGEOVER_MIN = 5;
/** What the playing rules allow, in minutes. Knockouts leave a choice, made on the day by how much time is left. */
export const halfLengths = (stage: Match["stage"]): number[] =>
  stage === "group" ? [13] : stage === "final" ? [17, 18, 19, 20] : [15, 16, 17];
/** Not in the plan; used only while a shootout is under way. */
export const SHOOTOUT_MIN = 5;

/** When a match that has kicked off ended, or should end. */
function matchEndMs(match: Match, kickoffMs: number, nowMs: number): number {
  if (match.status === "finished" && match.finishedAt !== null) return Date.parse(match.finishedAt);

  const half = (announcedS: number) =>
    match.halfLengthS * 1000 + Math.max((STOPPAGE_ALLOWANCE_MIN / 2) * MINUTE, announcedS * 1000);
  const h1End = match.h1EndedAt !== null ? Date.parse(match.h1EndedAt) : kickoffMs + half(match.h1StoppageS);
  const h2Start = match.h2StartedAt !== null ? Date.parse(match.h2StartedAt) : h1End + HALF_TIME_MIN * MINUTE;
  let end = match.h2EndedAt !== null ? Date.parse(match.h2EndedAt) : h2Start + half(match.h2StoppageS);
  const stage = stageOf(match);
  if (stage === "golden") end = Date.parse(match.goldenStartedAt!) + GOLDEN_PERIOD_S * 1000;
  else if (stage === "golden_wait") end = Math.max(end, nowMs) + GOLDEN_PERIOD_S * 1000;
  else if (stage === "penalties") end = Date.parse(match.goldenEndedAt ?? match.h2EndedAt ?? match.plannedAt) + SHOOTOUT_MIN * MINUTE;

  const live = match.status !== "scheduled" && match.status !== "finished";
  return live ? Math.max(end, nowMs) : end;
}

const kickedOff = (m: Match) => m.status !== "scheduled" && m.h1StartedAt !== null;

/** Matches that have kicked off, in the order they did, then the rest by number. In an emergency any group match may go first. */
function pitchOrder(matches: Match[]): Match[] {
  const byId = [...matches].sort((a, b) => a.id - b.id);
  const started = byId.filter(kickedOff).sort((a, b) => Date.parse(a.h1StartedAt!) - Date.parse(b.h1StartedAt!));
  return [...started, ...byId.filter((m) => !kickedOff(m))];
}

/**
 * Expected kickoffs, by match number. Nothing is expected earlier than planned. Lateness carries forward,
 * and shortening a break wins some of it back.
 */
export function computeSchedule(matches: Match[], nowMs: number): ScheduleEntry[] {
  /** When the pitch is ready for the next match, before any break. */
  let readyMs = -Infinity;

  const lastStartedId = Math.max(...matches.filter(kickedOff).map((m) => m.id));

  return pitchOrder(matches)
    .map((match) => {
      const plannedMs = Date.parse(match.plannedAt);
      const afterBreakMs = readyMs + match.breakBeforeMin * MINUTE;
      const entry = (expectedMs: number): ScheduleEntry => ({
        matchId: match.id,
        expectedAt: new Date(expectedMs).toISOString(),
        plannedAt: match.plannedAt,
      });

      const started = kickedOff(match);
      if (!started && match.status === "finished") {
        if (match.id < lastStartedId) return entry(plannedMs); // the day has moved past its slot and its break
        // A walkover without a kickoff uses no pitch time, and may be declared long before its slot.
        const declaredMs = match.finishedAt !== null ? Date.parse(match.finishedAt) + CHANGEOVER_MIN * MINUTE : -Infinity;
        readyMs = Math.max(afterBreakMs, declaredMs);
        return entry(plannedMs);
      }

      const kickoffMs =
        started && match.h1StartedAt !== null
          ? Date.parse(match.h1StartedAt)
          : Math.max(Math.max(plannedMs, afterBreakMs) + match.delayMin * MINUTE, nowMs);
      readyMs = matchEndMs(match, kickoffMs, nowMs) + CHANGEOVER_MIN * MINUTE;
      return entry(kickoffMs);
    })
    .sort((a, b) => a.matchId - b.matchId);
}
