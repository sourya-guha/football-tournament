import type { AwardKind } from "@/lib/types";

/** An announced award, with names already resolved. Public. */
export interface ShownAward {
  /** Changes when it is announced again or given to someone else, so each announcement plays once. */
  id: string;
  kind: AwardKind;
  matchId: number | null;
  winner: string;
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
  /** Null for teams. For Man of the Match, from that match only. */
  stats: { goals: number; assists: number; saves: number; /** Null if the player never kept goal. */ letIn: number | null } | null;
}

export interface AwardChoice {
  award: PickedAward | null;
  /** Everyone who may get it. */
  candidates: Candidate[];
}
