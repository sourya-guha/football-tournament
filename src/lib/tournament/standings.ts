import type { CoinToss, GambleRecord, Match, MatchEvent, StandingRow, Team, TieBreakReason } from "../types";
import { gamblePoints } from "./gamble-score";
import { countedEvents, matchOutcome, matchScore } from "./score";

export const WIN_POINTS = 4;
export const DRAW_POINTS = 2;
export const YELLOW_CARD_POINTS = 1;
export const RED_CARD_POINTS = 3;

export interface StandingsInput {
  teams: Team[];
  matches: Match[];
  events: MatchEvent[];
  gambles: GambleRecord[];
  /** Oldest first: when several cover the same tie, the last one wins. */
  tosses: CoinToss[];
}

type Row = Omit<StandingRow, "position" | "tieBreak">;

const CRITERIA: [TieBreakReason, (a: Row, b: Row) => number][] = [
  ["goal_difference", (a, b) => b.goalDifference - a.goalDifference],
  ["goals_for", (a, b) => b.goalsFor - a.goalsFor],
  ["cards", (a, b) => a.cardPoints - b.cardPoints],
];

/** The first criterion that separates two teams, or null if none does. */
function separate(a: Row, b: Row): { reason: TieBreakReason; order: number } | null {
  for (const [reason, compare] of CRITERIA) {
    const order = compare(a, b);
    if (order !== 0) return { reason, order };
  }
  return null;
}

/** Splits an ordered list wherever `same` is false for neighbours. */
function runs<T>(items: T[], same: (a: T, b: T) => boolean): T[][] {
  const out: T[][] = [];
  for (const item of items) {
    const run = out.at(-1);
    const last = run?.at(-1);
    if (run && last !== undefined && same(last, item)) run.push(item);
    else out.push([item]);
  }
  return out;
}

/** Orders teams level on points. `reasons[i]` is why ordered[i] is above ordered[i + 1]. */
function breakTie(tied: Row[], played: Match[], events: MatchEvent[], tosses: CoinToss[]) {
  const [first, second] = tied;
  if (tied.length === 2 && first && second) {
    const meeting = played.find((m) =>
      [m.homeTeamId, m.awayTeamId].every((id) => id === first.teamId || id === second.teamId),
    );
    const winner = meeting ? matchOutcome(meeting, events) : null;
    if (winner !== null) {
      const ordered = winner === first.teamId ? [first, second] : [second, first];
      return { ordered, reasons: ["head_to_head"] as TieBreakReason[] };
    }
  }

  const sorted = [...tied].sort((a, b) => separate(a, b)?.order ?? a.teamId - b.teamId);
  const ordered: Row[] = [];
  const reasons: TieBreakReason[] = [];
  for (const level of runs(sorted, (a, b) => separate(a, b) === null)) {
    const above = ordered.at(-1);
    const next = level[0];
    if (above && next) reasons.push(separate(above, next)?.reason ?? "unresolved");
    const toss = tosses.findLast((t) => level.every((r) => t.winningOrder.includes(r.teamId)));
    if (toss) level.sort((a, b) => toss.winningOrder.indexOf(a.teamId) - toss.winningOrder.indexOf(b.teamId));
    for (let i = 1; i < level.length; i++) reasons.push(toss ? "coin_toss" : "unresolved");
    ordered.push(...level);
  }
  return { ordered, reasons };
}

export function computeStandings({ teams, matches, events, gambles, tosses }: StandingsInput): StandingRow[] {
  const played = matches.filter((m) => m.stage === "group" && m.status === "finished");

  const rows = teams.map((team): Row => {
    const gamble = gamblePoints(team.id, matches, events, gambles).points;
    const row: Row = {
      teamId: team.id, played: 0, won: 0, drawn: 0, lost: 0,
      goalsFor: 0, goalsAgainst: 0, goalDifference: 0, cardPoints: 0,
      gamblePoints: gamble, points: gamble,
    };
    for (const match of played) {
      const isHome = match.homeTeamId === team.id;
      if (!isHome && match.awayTeamId !== team.id) continue;
      const score = matchScore(match, events);
      const winner = matchOutcome(match, events);
      row.played++;
      row.goalsFor += isHome ? score.home : score.away;
      row.goalsAgainst += isHome ? score.away : score.home;
      if (winner === null) row.drawn++;
      else if (winner === team.id) row.won++;
      else row.lost++;
      for (const e of countedEvents(match, events)) {
        if (e.teamId !== team.id) continue;
        if (e.type === "yellow") row.cardPoints += YELLOW_CARD_POINTS;
        else if (e.type === "red") row.cardPoints += RED_CARD_POINTS;
      }
    }
    row.goalDifference = row.goalsFor - row.goalsAgainst;
    row.points += row.won * WIN_POINTS + row.drawn * DRAW_POINTS;
    return row;
  });

  rows.sort((a, b) => b.points - a.points || a.teamId - b.teamId);
  return runs(rows, (a, b) => a.points === b.points)
    .flatMap((tied) => {
      const { ordered, reasons } = breakTie(tied, played, events, tosses);
      return ordered.map((row, i) => ({ ...row, tieBreak: reasons[i] ?? null }));
    })
    .map((row, i) => ({ position: i + 1, ...row }));
}

/** Groups of team ids that only a coin toss can separate. Before any match, that is everyone. */
export function unresolvedTies(rows: StandingRow[]): number[][] {
  return runs(
    [...rows].sort((a, b) => a.position - b.position),
    (above) => above.tieBreak === "unresolved",
  )
    .filter((run) => run.length > 1)
    .map((run) => run.map((r) => r.teamId));
}
