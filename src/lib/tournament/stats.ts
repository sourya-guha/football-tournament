import type { EventType, LineupEntry, Match, MatchEvent } from "../types";
import { goldenElapsedMs, goldenFromMs, halfElapsedMs } from "./clock";
import { countedEvents, matchScore } from "./score";
import { RED_CARD_POINTS, YELLOW_CARD_POINTS } from "./standings";

export const PLAYERS_PER_SIDE = 6;
/** The playing rules: a red card is this much playing time off, a player short. */
export const RED_CARD_MS = 10 * 60_000;

export interface StatCounts {
  goals: number;
  assists: number;
  shots: number;
  shotsOnTarget: number;
  saves: number;
  fouls: number;
  yellows: number;
  reds: number;
  corners: number;
  offsides: number;
  ownGoals: number;
}

export interface TeamStats extends StatCounts {
  /** 0 to 100, or null if possession was not recorded. The two sides add up to 100. */
  possessionPct: number | null;
}

export interface PlayerStats extends StatCounts {
  playerId: string;
  teamId: number;
  /** Matches in which the player was on the pitch. */
  appearances: number;
  /** Whole minutes, including stoppage, across all matches. */
  minutesPlayed: number;
}

const COUNTS: Partial<Record<EventType, (keyof StatCounts)[]>> = {
  goal: ["goals", "shots", "shotsOnTarget"],
  penalty_goal: ["goals", "shots", "shotsOnTarget"],
  penalty_miss: ["shots"],
  shot: ["shots"],
  shot_on_target: ["shots", "shotsOnTarget"],
  save: ["saves"],
  foul: ["fouls"],
  yellow: ["yellows"],
  red: ["reds"],
  corner: ["corners"],
  offside: ["offsides"],
  own_goal: ["ownGoals"],
};

const noCounts = (): StatCounts => ({
  goals: 0, assists: 0, shots: 0, shotsOnTarget: 0, saves: 0, fouls: 0,
  yellows: 0, reds: 0, corners: 0, offsides: 0, ownGoals: 0,
});

const isAssisted = (e: MatchEvent) => e.type === "goal" && e.relatedPlayerId !== null;

export const inOrder = (events: MatchEvent[]) =>
  [...events].sort(
    (a, b) => a.half - b.half || a.clockMs - b.clockMs || Date.parse(a.occurredAt) - Date.parse(b.occurredAt),
  );

/**
 * One match, both teams. `goals` is the score, so it includes the opponent's own goals. Pass `nowMs`
 * during a live match so possession counts up to now rather than to the last event.
 */
export function teamStats(match: Match, events: MatchEvent[], nowMs?: number): { home: TeamStats; away: TeamStats } {
  const counted = countedEvents(match, events);
  const score = matchScore(match, events);
  const possession = possessionPct(match, counted, nowMs);

  const side = (teamId: number | null, goals: number, pct: number | null): TeamStats => {
    const stats = { ...noCounts(), possessionPct: pct };
    for (const e of counted) {
      if (e.teamId !== teamId) continue;
      for (const key of COUNTS[e.type] ?? []) stats[key]++;
      if (isAssisted(e)) stats.assists++;
    }
    return { ...stats, goals };
  };
  return {
    home: side(match.homeTeamId, score.home, possession),
    away: side(match.awayTeamId, score.away, possession === null ? null : 100 - possession),
  };
}

/** Home share. Time before the first possession event of a half belongs to nobody. */
function possessionPct(match: Match, counted: MatchEvent[], nowMs: number | undefined): number | null {
  let home = 0;
  let total = 0;
  for (const half of [1, 2] as const) {
    const inHalf = inOrder(counted.filter((e) => e.half === half));
    const changes = inHalf.filter((e) => e.type === "possession");
    const ended = (half === 1 ? match.h1EndedAt : match.h2EndedAt) !== null;
    const endMs = ended || nowMs !== undefined ? halfElapsedMs(match, half, nowMs ?? 0) : (inHalf.at(-1)?.clockMs ?? 0);
    changes.forEach((change, i) => {
      const until = Math.min(changes[i + 1]?.clockMs ?? endMs, endMs);
      const held = Math.max(0, until - change.clockMs);
      total += held;
      if (change.teamId === match.homeTeamId) home += held;
    });
  }
  return total === 0 ? null : Math.round((home / total) * 100);
}

/** Playing time in this match up to `nowMs`, and at an event. Half time and the wait for the Golden Period don't count. */
export function playingTime(match: Match, nowMs: number) {
  const h1 = halfElapsedMs(match, 1, nowMs);
  const full = h1 + halfElapsedMs(match, 2, nowMs);
  const total = full + goldenElapsedMs(match, nowMs);
  const from = goldenFromMs(match);
  const at = (e: MatchEvent) =>
    e.half === 1 ? Math.min(e.clockMs, h1) : e.clockMs >= from ? Math.min(full + e.clockMs - from, total) : Math.min(h1 + e.clockMs, full);
  return { total, at };
}

/** Replays substitutions and red cards. `onChange` hears of each player coming on or going off. */
export function replayPitch(
  match: Match,
  lineups: LineupEntry[],
  events: MatchEvent[],
  onChange?: (playerId: string, teamId: number, on: boolean, event: MatchEvent | null) => void,
) {
  const onPitchTeam = new Map<string, number>();
  const sentOff = new Map<string, number>();
  const enter = (playerId: string, teamId: number, event: MatchEvent | null) => {
    // Whoever was sent off may return, but only by a change that says so.
    if (onPitchTeam.has(playerId)) return;
    sentOff.delete(playerId);
    onPitchTeam.set(playerId, teamId);
    onChange?.(playerId, teamId, true, event);
  };
  const leave = (playerId: string, event: MatchEvent) => {
    const teamId = onPitchTeam.get(playerId);
    if (teamId === undefined) return;
    onPitchTeam.delete(playerId);
    onChange?.(playerId, teamId, false, event);
  };

  for (const l of lineups) if (l.matchId === match.id && l.isStarter) enter(l.playerId, l.teamId, null);
  for (const e of inOrder(countedEvents(match, events))) {
    if (e.type === "sub") {
      if (e.playerId !== null) leave(e.playerId, e);
      if (e.relatedPlayerId !== null) enter(e.relatedPlayerId, e.teamId, e);
    } else if (e.type === "red" && e.playerId !== null) {
      leave(e.playerId, e);
      sentOff.set(e.playerId, e.teamId);
    }
  }
  return onPitchTeam;
}

/**
 * Replays who is in goal, by team. A sub for the goalkeeper goes in goal, unless a "keeper" event then says otherwise.
 * After the goalkeeper's red card nobody is, until someone takes that place or a "keeper" event names a player.
 */
export function replayKeepers(
  match: Match,
  lineups: LineupEntry[],
  events: MatchEvent[],
  onChange?: (teamId: number, playerId: string | null, event: MatchEvent | null) => void,
) {
  const keepers = new Map<number, string>();
  /** The goalkeeper who was sent off, and so whose place in goal the next one takes. */
  const emptied = new Map<number, string>();
  const put = (teamId: number, playerId: string | null, event: MatchEvent | null) => {
    if ((keepers.get(teamId) ?? null) === playerId) return;
    if (playerId === null) keepers.delete(teamId);
    else keepers.set(teamId, playerId);
    onChange?.(teamId, playerId, event);
  };

  for (const l of lineups) if (l.matchId === match.id && l.isStarter && l.isKeeper) put(l.teamId, l.playerId, null);
  for (const e of inOrder(countedEvents(match, events))) {
    if (e.playerId === null) continue;
    if (e.type === "keeper") {
      emptied.delete(e.teamId);
      put(e.teamId, e.playerId, e);
    } else if (e.type === "red" && keepers.get(e.teamId) === e.playerId) {
      emptied.set(e.teamId, e.playerId);
      put(e.teamId, null, e);
    } else if (e.type === "sub" && (keepers.get(e.teamId) === e.playerId || emptied.get(e.teamId) === e.playerId)) {
      emptied.delete(e.teamId);
      put(e.teamId, e.relatedPlayerId, e);
    }
  }
  return keepers;
}

export interface Suspension {
  playerId: string;
  /** Playing time left before the team may have that place back. 0 once it may. */
  leftMs: number;
}
export interface PitchSide {
  playerIds: string[];
  /** Places lost to a red card and not filled again yet, the first one first. */
  suspended: Suspension[];
}

/** Who is on the pitch now, for the console. */
export function onPitch(match: Match, lineups: LineupEntry[], events: MatchEvent[], nowMs: number): { home: PitchSide; away: PitchSide } {
  const current = [...replayPitch(match, lineups, events)];
  const time = playingTime(match, nowMs);
  const suspended = new Map<string, { teamId: number; at: number }>();
  for (const e of inOrder(countedEvents(match, events))) {
    if (e.playerId === null) continue;
    if (e.type === "red") suspended.set(e.playerId, { teamId: e.teamId, at: time.at(e) });
    // The place is filled, by that player or by another.
    else if (e.type === "sub") suspended.delete(e.playerId);
  }
  const side = (teamId: number | null): PitchSide => ({
    playerIds: current.filter(([, team]) => team === teamId).map(([playerId]) => playerId),
    suspended: [...suspended].filter(([, s]) => s.teamId === teamId)
      .map(([playerId, s]) => ({ playerId, leftMs: Math.max(0, s.at + RED_CARD_MS - time.total) })),
  });
  return { home: side(match.homeTeamId), away: side(match.awayTeamId) };
}

/** Totals for everyone named in a line-up or event, ordered by player id. */
export function playerStats(events: MatchEvent[], matches: Match[], lineups: LineupEntry[], nowMs: number): PlayerStats[] {
  const all = new Map<string, PlayerStats>();
  const playedMs = new Map<string, number>();
  const statsFor = (playerId: string, teamId: number) => {
    let stats = all.get(playerId);
    if (!stats) {
      stats = { playerId, teamId, ...noCounts(), appearances: 0, minutesPlayed: 0 };
      all.set(playerId, stats);
    }
    return stats;
  };
  for (const l of lineups) statsFor(l.playerId, l.teamId);

  for (const match of matches) {
    for (const e of countedEvents(match, events)) {
      if (e.playerId !== null) {
        const stats = statsFor(e.playerId, e.teamId);
        for (const key of COUNTS[e.type] ?? []) stats[key]++;
      }
      if (e.relatedPlayerId !== null) {
        const related = statsFor(e.relatedPlayerId, e.teamId);
        if (isAssisted(e)) related.assists++;
      }
    }

    if (match.status === "scheduled" || match.walkoverWinnerId !== null) continue;
    const { total: fullMs, at } = playingTime(match, nowMs);
    const timeOf = (e: MatchEvent | null) => (e === null ? 0 : at(e));

    const cameOnAt = new Map<string, number>();
    const appeared = new Set<string>();
    const stop = (playerId: string, atMs: number) => {
      const from = cameOnAt.get(playerId) ?? atMs;
      playedMs.set(playerId, (playedMs.get(playerId) ?? 0) + Math.max(0, atMs - from));
    };
    const stillOn = replayPitch(match, lineups, events, (playerId, teamId, on, event) => {
      statsFor(playerId, teamId);
      if (on) {
        cameOnAt.set(playerId, timeOf(event));
        appeared.add(playerId);
      } else stop(playerId, timeOf(event));
    });
    for (const playerId of stillOn.keys()) stop(playerId, fullMs);
    for (const playerId of appeared) {
      const stats = all.get(playerId);
      if (stats) stats.appearances++;
    }
  }

  return [...all.values()]
    .map((s) => ({ ...s, minutesPlayed: Math.floor((playedMs.get(s.playerId) ?? 0) / 60_000) }))
    .sort((a, b) => (a.playerId < b.playerId ? -1 : 1));
}

export interface Leaders {
  goals: PlayerStats[];
  assists: PlayerStats[];
  saves: PlayerStats[];
  /** Most card points first: red 3, yellow 1. */
  cards: PlayerStats[];
}

/** Full ranked lists without the zeros. Equal totals go to whoever needed fewer minutes. */
export function leaders(stats: PlayerStats[]): Leaders {
  const rank = (value: (s: PlayerStats) => number, then: (s: PlayerStats) => number = () => 0) =>
    stats
      .filter((s) => value(s) > 0)
      .sort(
        (a, b) =>
          value(b) - value(a) ||
          then(b) - then(a) ||
          a.minutesPlayed - b.minutesPlayed ||
          (a.playerId < b.playerId ? -1 : 1),
      );
  return {
    goals: rank((s) => s.goals, (s) => s.assists),
    assists: rank((s) => s.assists, (s) => s.goals),
    saves: rank((s) => s.saves),
    cards: rank((s) => s.yellows * YELLOW_CARD_POINTS + s.reds * RED_CARD_POINTS),
  };
}
