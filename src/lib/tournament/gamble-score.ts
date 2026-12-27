import type { GambleRecord, GambleState, Match, MatchEvent, OpenedGamble, Team } from "../types";
import { matchOutcome } from "./score";

/**
 * - `none`: no gamble, and nothing decided yet
 * - `pending`: a gamble whose match is not finished. Says that a gamble exists, so never publish it.
 * - `unopened`: not opened by the time the match finished
 * - `missed`: none placed in all three matches
 * - `void`: walkover
 */
export type GambleStatus = "none" | "pending" | "correct" | "wrong" | "drawn" | "unopened" | "missed" | "void";

export interface GambleResult {
  points: number;
  status: GambleStatus;
  matchId: number | null;
}

/** A team's group matches in play order. */
function groupMatchesOf(teamId: number, matches: Match[]): Match[] {
  return matches
    .filter((m) => m.stage === "group" && (m.homeTeamId === teamId || m.awayTeamId === teamId))
    .sort((a, b) => a.id - b.id);
}

export function gamblePoints(
  teamId: number,
  matches: Match[],
  events: MatchEvent[],
  gambles: GambleRecord[],
): GambleResult {
  const own = groupMatchesOf(teamId, matches);
  const records = gambles
    .filter((g) => g.teamId === teamId)
    .map((gamble) => ({ gamble, match: own.find((m) => m.id === gamble.matchId) }));

  // The server voids gambles on walkovers, so the team may hold a second, valid one.
  const active = records.find((r) => r.match?.walkoverWinnerId == null);
  if (active) {
    const { gamble, match } = active;
    const result = (points: number, status: GambleStatus) => ({ points, status, matchId: gamble.matchId });
    if (match?.status !== "finished") return result(0, "pending");
    if (gamble.openedPick === null) return result(-1, "unopened");
    const winner = matchOutcome(match, events);
    if (winner === null) return result(0, "drawn");
    return (gamble.openedPick === "win") === (winner === teamId) ? result(1, "correct") : result(-1, "wrong");
  }

  const voidedMatchId = records[0]?.gamble.matchId ?? null;
  const allPlayed = own.length === 3 && own.every((m) => m.status === "finished");
  // If the last match was a walkover, there was no kickoff left to gamble before.
  if (allPlayed && own[2]?.walkoverWinnerId == null) return { points: -1, status: "missed", matchId: null };
  return { points: 0, status: allPlayed || voidedMatchId !== null ? "void" : "none", matchId: voidedMatchId };
}

/** True when `matchId` has not started and is the team's last chance to place its compulsory gamble. */
export function mustGambleNow(teamId: number, matchId: number, matches: Match[], hasActiveGamble: boolean): boolean {
  if (hasActiveGamble) return false;
  const open = groupMatchesOf(teamId, matches).filter((m) => m.status === "scheduled" && m.walkoverWinnerId === null);
  return open.length === 1 && open[0]?.id === matchId;
}

export function gambleStates({ teams, matches, events, gambles, openedGambles, gambledTeamIds }: {
  teams: Team[];
  matches: Match[];
  /** Without voided ones. */
  events: MatchEvent[];
  gambles: GambleRecord[];
  openedGambles: OpenedGamble[];
  /** Teams with a gamble in place, sealed or opened. */
  gambledTeamIds: number[];
}): GambleState[] {
  return teams.map(({ id }) => {
    const pick = openedGambles.find((g) => g.teamId === id)?.pick ?? null;
    const { status } = gamblePoints(id, matches, events, gambles);
    return {
      teamId: id,
      status: pick ? "opened" : gambledTeamIds.includes(id) ? "sealed" : "not_gambled",
      pick,
      result: status === "none" || status === "pending" || status === "void" ? null : status,
    };
  });
}
