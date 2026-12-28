import type { LineupEntry, MatchEvent, Player } from "./types";

/** Body of GET /api/match/[id]: what the match page needs beyond the live snapshot. Public. */
export interface MatchDetail {
  serverNow: string;
  /** The version of the public data this has at least reached. Missing if unknown. */
  version?: number;
  matchId: number;
  /** Undone events are left out. */
  events: MatchEvent[];
  lineups: LineupEntry[];
  /** Both current squads. */
  players: Player[];
  /** Removed since, but named in this match's events or line-ups. */
  formerPlayers: Player[];
}
