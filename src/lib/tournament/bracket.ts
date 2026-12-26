import type { Match, MatchEvent, StandingRow } from "../types";
import { matchOutcome } from "./score";
import { unresolvedTies } from "./standings";

export const QUALIFIER_1 = 10;
export const ELIMINATOR = 11;
export const QUALIFIER_2 = 12;
export const FINAL = 13;

export interface BracketMatch {
  matchId: number;
  homeTeamId: number | null;
  awayTeamId: number | null;
  /** Placeholders to show while the team is unknown. */
  homeLabel: string;
  awayLabel: string;
}

export interface Bracket {
  /** Matches 10 to 13, in order. */
  matches: BracketMatch[];
  championId: number | null;
}

/**
 * Teams stay null until known: the top four need every group match in `matches` finished and no coin
 * toss outstanding. Once a knockout has started its stored teams are used, so a late correction to the
 * table cannot change who is playing.
 */
export function resolveBracket(finalStandings: StandingRow[] | null, matches: Match[], events: MatchEvent[]): Bracket {
  const rows = finalStandings ?? [];
  const groupDone = matches.every((m) => m.stage !== "group" || m.status === "finished");
  const awaitingToss = new Set(unresolvedTies(rows).flat());
  const place = (position: number) => {
    const teamId = rows.find((r) => r.position === position)?.teamId;
    return groupDone && teamId !== undefined && !awaitingToss.has(teamId) ? teamId : null;
  };

  const find = (id: number) => matches.find((m) => m.id === id);
  const winner = (id: number) => {
    const match = find(id);
    return match ? matchOutcome(match, events) : null;
  };
  const loser = (id: number) => {
    const match = find(id);
    const won = winner(id);
    if (!match || won === null) return null;
    return won === match.homeTeamId ? match.awayTeamId : match.homeTeamId;
  };

  const slot = (
    matchId: number,
    [homeLabel, homeTeamId]: [string, number | null],
    [awayLabel, awayTeamId]: [string, number | null],
  ): BracketMatch => {
    const stored = find(matchId);
    const started = stored !== undefined && stored.status !== "scheduled";
    return {
      matchId, homeLabel, awayLabel,
      homeTeamId: started ? stored.homeTeamId : homeTeamId,
      awayTeamId: started ? stored.awayTeamId : awayTeamId,
    };
  };

  return {
    matches: [
      slot(QUALIFIER_1, ["1st place", place(1)], ["2nd place", place(2)]),
      slot(ELIMINATOR, ["3rd place", place(3)], ["4th place", place(4)]),
      slot(QUALIFIER_2, ["Loser of Qualifier 1", loser(QUALIFIER_1)], ["Winner of Eliminator", winner(ELIMINATOR)]),
      slot(FINAL, ["Winner of Qualifier 1", winner(QUALIFIER_1)], ["Winner of Qualifier 2", winner(QUALIFIER_2)]),
    ],
    championId: winner(FINAL),
  };
}
