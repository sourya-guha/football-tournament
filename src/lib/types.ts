/** Shared domain types. Rows are snake_case in Postgres; `src/lib/server/data.ts` maps them to these. */

export type Role = "viewer" | "captain" | "admin";
export type Stage = "group" | "q1" | "eliminator" | "q2" | "final";
export type MatchStatus = "scheduled" | "first_half" | "half_time" | "second_half" | "penalties" | "finished";
export type Position = "GK" | "DEF" | "MID" | "FWD";
export type Pick = "win" | "loss";

/**
 * `shot` means off target. `goal` and `penalty_goal` also count as a shot and a shot on target.
 * `own_goal` is stored against the player's own team and scored for the opponent.
 * `sub`: playerId goes off, relatedPlayerId comes on. After a red card has been served, playerId is the player who was
 * sent off, and relatedPlayerId whoever fills the place, which may be the same player. `possession`: teamId now has the ball.
 * Shootout kicks never count as goals.
 */
export type EventType =
  | "goal" | "penalty_goal" | "penalty_miss" | "own_goal" | "shot" | "shot_on_target" | "save" | "foul"
  | "yellow" | "red" | "corner" | "offside" | "sub" | "keeper" | "possession" | "shootout_scored" | "shootout_missed";

export interface Team {
  id: number;
  name: string;
  shortName: string;
  group: "A" | "B";
  captainName: string;
  colour: string | null;
  /** An admin can take the team's poster off the site. */
  posterHidden: boolean;
}

export interface Player {
  id: string;
  teamId: number;
  name: string;
  photoUrl: string | null;
  jerseyNo: number;
  position: Position;
  /** On the squad list only. It gives no access to anything. */
  squadRole: "captain" | "vice" | null;
  batchYear: number | null;
}

/** All instants are ISO strings. Ids 1-9 are group matches; 10 Q1, 11 eliminator, 12 Q2, 13 final. */
export interface Match {
  id: number;
  stage: Stage;
  homeTeamId: number | null;
  awayTeamId: number | null;
  status: MatchStatus;
  plannedAt: string;
  delayMin: number;
  breakBeforeMin: number;
  breakLabel: string | null;
  halfLengthS: number;
  h1StartedAt: string | null;
  h1EndedAt: string | null;
  h2StartedAt: string | null;
  h2EndedAt: string | null;
  /**
   * A knockout that is level at full time. The status stays `second_half` until the period ends: once `h2EndedAt` is
   * set, full time has been called. Ask `stageOf` rather than reading these.
   */
  goldenStartedAt: string | null;
  goldenEndedAt: string | null;
  finishedAt: string | null;
  h1StoppageS: number;
  h2StoppageS: number;
  walkoverWinnerId: number | null;
  version: number;
}

export interface LineupEntry {
  matchId: number;
  teamId: number;
  playerId: string;
  isStarter: boolean;
  isKeeper: boolean;
}

export interface MatchEvent {
  id: string;
  matchId: number;
  teamId: number;
  type: EventType;
  playerId: string | null;
  relatedPlayerId: string | null;
  half: 1 | 2;
  /** Milliseconds since that half started. In the Golden Period too, still counted from the second half. */
  clockMs: number;
  occurredAt: string;
  voided: boolean;
}

/** What scoring needs. The server builds it; unopened picks are never present because nobody knows them. */
export interface GambleRecord {
  matchId: number;
  teamId: number;
  openedPick: Pick | null;
}

/** Safe to publish. */
export interface OpenedGamble {
  matchId: number;
  teamId: number;
  pick: Pick;
  openedAt: string;
}

/** How a team's gamble stands. Safe to publish, because it never holds the match of a sealed one. */
export interface GambleState {
  teamId: number;
  status: "not_gambled" | "sealed" | "opened";
  /** Once opened. Viewers get it only at full time, so an opened one without a pick is still to be announced. */
  pick: Pick | null;
  /** Once its match has finished. `missed` costs a point. */
  result: "correct" | "wrong" | "drawn" | "missed" | null;
}

export interface CoinToss {
  /** Team ids, best first. */
  winningOrder: number[];
}

export type TieBreakReason = "head_to_head" | "goal_difference" | "goals_for" | "cards" | "coin_toss" | "unresolved";

export interface StandingRow {
  position: number;
  teamId: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  cardPoints: number;
  gamblePoints: number;
  points: number;
  /** Why this team sits above the next one when they are level on points; otherwise null. */
  tieBreak: TieBreakReason | null;
}

export interface ScheduleEntry {
  matchId: number;
  /** Expected kickoff, or the real one once started. */
  expectedAt: string;
  plannedAt: string;
}

/** Body of GET /api/live. Public: no emails, user ids or unopened gambles. */
export interface LiveSnapshot {
  serverNow: string;
  teams: Team[];
  matches: Match[];
  scores: Record<number, { home: number; away: number; shootoutHome: number; shootoutAway: number }>;
  schedule: ScheduleEntry[];
  standings: StandingRow[];
  /** The live match, or the latest finished one, with names already resolved. */
  current: {
    matchId: number;
    events: (MatchEvent & { playerName: string | null; relatedPlayerName: string | null })[];
  } | null;
  openedGambles: OpenedGamble[];
  /** One for every team. */
  gambles: GambleState[];
}

export type AwardKind = "winner" | "runner-up" | "mvp" | "golden-boot" | "golden-glove" | "playmaker" | "defender" | "motm";

/** One given award. Man of the Match has one for each match. Winner and Runner-up go to teams, the rest to players. */
export interface Award {
  id: string;
  kind: AwardKind;
  matchId: number | null;
  teamId: number | null;
  playerId: string | null;
  /** The other winner of a shared award. Golden Boot and Best Defender only. */
  player2Id: string | null;
  note: string | null;
  /** Null while only admins may know. Never send such an award to anyone else. */
  announcedAt: string | null;
}

export interface GalleryPhoto {
  id: string;
  /** About 40 KB, for the grid. */
  smallUrl: string;
  /** About 250 KB, loaded only when opened. */
  largeUrl: string;
  /** Of the large copy. */
  width: number;
  height: number;
  caption: string;
}

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };
