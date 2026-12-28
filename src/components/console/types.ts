import type { ErrorCode, ServerResult } from "@/lib/server/errors";
import type { GambleState, LineupEntry, Match, MatchEvent, OpenedGamble, Player, ScheduleEntry, Team } from "@/lib/types";

// Types only: nothing from src/lib/server may run in the browser.
export type { ErrorCode, ServerResult };

/** Everything the console needs for one match. Admins only. Never holds a sealed pick. */
export interface ConsoleState {
  serverNow: string;
  match: Match;
  /** Home first. Empty until a knockout's teams are known. */
  teams: Team[];
  /** The teams not playing here, to name whoever has not gambled. Missing in a copy saved by an older version. */
  otherTeams?: Team[];
  players: Player[];
  /** Only for names on older events. */
  removedPlayers: Player[];
  lineups: LineupEntry[];
  events: MatchEvent[];
  openedGambles: OpenedGamble[];
  /** Known at half time only; null at any other time, because it would reveal which match a gamble is on. */
  sealedTeamIds: number[] | null;
  /** Each team's line-up from its last match, while this one has not started. */
  previousLineups: LineupEntry[];
  otherLiveMatchId: number | null;
  nextMatchId: number | null;
}

export interface ListState {
  serverNow: string;
  teams: Team[];
  matches: Match[];
  scores: Record<number, { home: number; away: number; shootoutHome: number; shootoutAway: number }>;
  schedule: ScheduleEntry[];
  gambles: GambleState[];
}

/** What POST /console/sync answers for one queued change. */
export type SyncResult = ServerResult<{ event: MatchEvent } | { match: Match }>;

/** `offline` is added by the browser when no answer came back. */
export type ActResult<T> = { ok: true; data: T } | { ok: false; error: string; code: ErrorCode | "offline"; teamIds?: number[] };
