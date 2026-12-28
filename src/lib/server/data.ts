import "server-only";
import type {
  CoinToss, GambleRecord, LineupEntry, Match, MatchEvent, OpenedGamble, Pick, Player, Team,
} from "@/lib/types";
import { db } from "./db";
import { openDueGambles, type StoredGamble } from "./gambles";

export interface TournamentData {
  teams: Team[];
  /** Current squads. */
  players: Player[];
  /** Kept only so that names on old events and line-ups still resolve. Never list these as squad members. */
  removedPlayers: Player[];
  matches: Match[];
  lineups: LineupEntry[];
  /** Oldest first. Includes voided ones, marked `voided`, for the console. */
  events: MatchEvent[];
  /**
   * For scoring, from the second half on, because until then the match a gamble is on is private.
   * A gamble voided by a walkover is included, so its team does not count as never having placed one.
   */
  gambles: GambleRecord[];
  openedGambles: OpenedGamble[];
  /** Teams with a gamble in place. Public, but never say which match a sealed one is on. */
  gambledTeamIds: number[];
  /** Oldest first, so the last one wins. */
  tosses: CoinToss[];
}

/* eslint-disable @typescript-eslint/no-explicit-any -- rows come from an untyped client; these mappers give them types */
const iso = (v: string | null) => (v === null ? null : new Date(v).toISOString());

export const toTeam = (r: any): Team => ({
  id: r.id, name: r.name, shortName: r.short_name, group: r.group_name, captainName: r.captain_name, colour: r.colour,
  posterHidden: r.poster_hidden,
});

export const toPlayer = (r: any): Player => ({
  id: r.id, teamId: r.team_id, name: r.name, jerseyNo: r.jersey_no, position: r.position, squadRole: r.squad_role, batchYear: r.batch_year,
  photoUrl: r.photo_path ? `/files/photos/${r.photo_path}` : null,
});

export const toMatch = (r: any): Match => ({
  id: r.id, stage: r.stage, homeTeamId: r.home_team_id, awayTeamId: r.away_team_id, status: r.status,
  plannedAt: new Date(r.planned_at).toISOString(), delayMin: r.delay_min, breakBeforeMin: r.break_before_min, breakLabel: r.break_label,
  halfLengthS: r.half_length_s, h1StartedAt: iso(r.h1_started_at), h1EndedAt: iso(r.h1_ended_at),
  h2StartedAt: iso(r.h2_started_at), h2EndedAt: iso(r.h2_ended_at),
  goldenStartedAt: iso(r.golden_started_at), goldenEndedAt: iso(r.golden_ended_at), finishedAt: iso(r.finished_at),
  h1StoppageS: r.h1_stoppage_s, h2StoppageS: r.h2_stoppage_s, walkoverWinnerId: r.walkover_winner_id, version: r.version,
});

export const toLineupEntry = (r: any): LineupEntry => ({
  matchId: r.match_id, teamId: r.team_id, playerId: r.player_id, isStarter: r.is_starter, isKeeper: r.is_keeper,
});

export const toEvent = (r: any): MatchEvent => ({
  id: r.id, matchId: r.match_id, teamId: r.team_id, type: r.type, playerId: r.player_id, relatedPlayerId: r.related_player_id,
  half: r.half, clockMs: r.clock_ms, occurredAt: new Date(r.occurred_at).toISOString(), voided: r.voided_at !== null,
});

const PAGE = 1000; // the API never returns more rows than this at once

async function all(table: string, columns: string, order: string[]): Promise<any[]> {
  const rows: any[] = [];
  for (;;) {
    let query = db().from(table).select(columns);
    for (const column of order) query = query.order(column);
    const { data, error } = await query.range(rows.length, rows.length + PAGE - 1);
    if (error) throw new Error(`Could not load ${table}: ${error.message}`);
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}

/** Everything the public pages and the console need, after opening the gambles whose first half is over. Holds no emails, user ids or unopened gambles. */
export async function loadTournament(): Promise<TournamentData> {
  const [teams, players, matches, lineups, events, storedGambles, tosses] = await Promise.all([
    all("teams", "*", ["id"]),
    all("players", "*", ["team_id", "jersey_no", "id"]),
    all("matches", "*", ["id"]),
    all("lineups", "*", ["match_id", "team_id", "player_id"]),
    all("match_events", "*", ["match_id", "half", "clock_ms", "created_at", "id"]),
    all("gambles", "id, match_id, team_id, locked_at, opened_at, opened_pick, voided_at", ["match_id", "team_id", "id"]),
    all("tiebreak_tosses", "winning_order", ["id"]),
  ]);
  const matchById = new Map(matches.map((m) => [m.id, m]));
  const gambles = await openDueGambles(storedGambles as StoredGamble[], (id) => matchById.get(id)?.status);
  const active = gambles.filter((g) => !g.voided_at);
  const opened = active.filter((g) => g.opened_at);
  const scorable = gambles.filter((g) => {
    const match = matchById.get(g.match_id);
    if (g.voided_at) return match.walkover_winner_id !== null;
    return g.locked_at && (g.opened_at || ["second_half", "penalties", "finished"].includes(match.status));
  });
  return {
    teams: teams.map(toTeam),
    players: players.filter((p) => !p.removed_at).map(toPlayer),
    removedPlayers: players.filter((p) => p.removed_at).map(toPlayer),
    matches: matches.map(toMatch),
    lineups: lineups.map(toLineupEntry),
    events: events.map(toEvent),
    gambles: scorable.map((g) => ({ matchId: g.match_id, teamId: g.team_id, openedPick: g.opened_pick as Pick | null })),
    openedGambles: opened.map((g) => ({
      matchId: g.match_id, teamId: g.team_id, pick: g.opened_pick as Pick, openedAt: new Date(g.opened_at!).toISOString(),
    })),
    gambledTeamIds: active.map((g) => g.team_id as number).sort((a, b) => a - b),
    tosses: tosses.map((t) => ({ winningOrder: t.winning_order })),
  };
}
