import type { Match, MatchEvent } from "../types";

export interface MatchScore {
  home: number;
  away: number;
  shootoutHome: number;
  shootoutAway: number;
}

export const WALKOVER_GOALS = 3;

/** This match's events that count: nothing voided, and nothing at all in a walkover. */
export function countedEvents(match: Match, events: MatchEvent[]): MatchEvent[] {
  if (match.walkoverWinnerId !== null) return [];
  return events.filter((e) => e.matchId === match.id && !e.voided);
}

/** `events` may cover the whole tournament. */
export function matchScore(match: Match, events: MatchEvent[]): MatchScore {
  const score: MatchScore = { home: 0, away: 0, shootoutHome: 0, shootoutAway: 0 };
  if (match.walkoverWinnerId !== null) {
    if (match.walkoverWinnerId === match.homeTeamId) score.home = WALKOVER_GOALS;
    else if (match.walkoverWinnerId === match.awayTeamId) score.away = WALKOVER_GOALS;
    return score;
  }
  for (const e of countedEvents(match, events)) {
    const isHome = e.teamId === match.homeTeamId;
    if (!isHome && e.teamId !== match.awayTeamId) continue;
    if (e.type === "goal" || e.type === "penalty_goal") score[isHome ? "home" : "away"]++;
    else if (e.type === "own_goal") score[isHome ? "away" : "home"]++;
    else if (e.type === "shootout_scored") score[isHome ? "shootoutHome" : "shootoutAway"]++;
  }
  return score;
}

/** Winning team id. Null for a draw, and until the match is finished. */
export function matchOutcome(match: Match, events: MatchEvent[]): number | null {
  if (match.status !== "finished") return null;
  if (match.walkoverWinnerId !== null) return match.walkoverWinnerId;
  const s = matchScore(match, events);
  let margin = s.home - s.away;
  if (margin === 0 && match.stage !== "group") margin = s.shootoutHome - s.shootoutAway;
  return margin === 0 ? null : margin > 0 ? match.homeTeamId : match.awayTeamId;
}
