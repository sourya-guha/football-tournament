import type { AwardFigures } from "@/lib/tournament";
import type { AwardKind } from "@/lib/types";

/** An announced award, with names already resolved. Public. */
export interface ShownAward {
  /** Changes when it is announced again or given to someone else, so each announcement plays once. */
  id: string;
  kind: AwardKind;
  matchId: number | null;
  /** Both names, if two share it. */
  winner: string;
  /** Set only when two share it, to name each with their team. */
  shared?: { name: string; team: string | null }[];
  detail: string | null;
}

/** Everything the Awards page shows. Public: an award that isn't announced is not in here at all. */
export interface PublicAwards {
  madeAt: string;
  awards: ShownAward[];
  matches: { id: number; label: string; teams: string; score: string | null; finished: boolean }[];
}

/** For admins only, because it may not be announced. */
export interface PickedAward {
  id: string;
  kind: AwardKind;
  matchId: number | null;
  /** The team's or player's id. */
  winnerId: string;
  /** The other winner of a shared award. */
  secondId: string | null;
  winner: string;
  note: string | null;
  announced: boolean;
  /** Send this back with a change, so that it is refused if another admin was faster. */
  seen: string;
}

export interface Candidate {
  id: string;
  name: string;
  /** The player's number and team, or the team's captain. */
  detail: string;
  /** Null for teams, and for a player who took no part. For Man of the Match, from that match only. */
  stats: AwardFigures | null;
  /** The place by the award's usual standard, or null for whoever isn't in the running. */
  rank: number | null;
}

export interface AwardChoice {
  award: PickedAward | null;
  /** Everyone who may get it. */
  candidates: Candidate[];
}
