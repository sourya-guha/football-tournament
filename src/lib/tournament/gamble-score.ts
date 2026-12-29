import type { GambleRecord, GambleState, Match, MatchEvent, OpenedGamble, Team } from "../types";
import { matchOutcome } from "./score";

/**
 * - `none`: no gamble, and nothing decided yet
 * - `pending`: a gamble whose match is not finished, or that the server has not managed to open yet. Says that a gamble exists, so never publish it.
 * - `missed`: none placed in all three matches
 * - `void`: walkover
 */
export type GambleStatus = "none" | "pending" | "correct" | "wrong" | "drawn" | "missed" | "void";

export interface GambleResult {
  points: number;
  status: GambleStatus;
  matchId: number | null;
}

/** When a match was decided for gambling: its kickoff, or when the walkover was declared. */
const playedAt = (m: Match) => Date.parse((m.walkoverWinnerId === null ? m.h1StartedAt : m.finishedAt) ?? m.plannedAt);

/** A team's group matches in the order they were played, which may not be the order of their numbers. */
function groupMatchesOf(teamId: number, matches: Match[]): Match[] {
  return matches
    .filter((m) => m.stage === "group" && (m.homeTeamId === teamId || m.awayTeamId === teamId))
    .sort((a, b) => playedAt(a) - playedAt(b) || a.id - b.id);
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
    if (match?.status !== "finished" || gamble.openedPick === null) return result(0, "pending");
    const winner = matchOutcome(match, events);
    if (winner === null) return result(-1, "drawn"); // neither a win nor a loss, so both picks are wrong
    return (gamble.openedPick === "win") === (winner === teamId) ? result(1, "correct") : result(-1, "wrong");
  }

  const voidedMatchId = records[0]?.gamble.matchId ?? null;
  const allPlayed = own.length === 3 && own.every((m) => m.status === "finished");
  // If the last match was a walkover, there was no kickoff left to gamble before.
  if (allPlayed && own[2]?.walkoverWinnerId == null) return { points: -1, status: "missed", matchId: null };
  return { points: 0, status: allPlayed || voidedMatchId !== null ? "void" : "none", matchId: voidedMatchId };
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
