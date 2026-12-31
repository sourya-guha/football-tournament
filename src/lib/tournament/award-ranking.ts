import type { AwardKind, LineupEntry, Match, MatchEvent, Position } from "../types";
import { countedEvents } from "./score";
import { inOrder, playerStats, playingTime, replayKeepers, replayPitch, type PlayerStats } from "./stats";

/*
 * An order of merit for each player's award, to help the admin choose. It is advice and decides nothing.
 *   Golden Boot      as at the World Cup: goals, then assists, then fewer minutes played.
 *   Golden Glove     clean sheets, then goals let in for each match's worth of play, then the share of shots saved.
 *   Playmaker        as in the Premier League: assists, then fewer minutes played.
 *   Best Defender    defenders first: clean sheets, then goals let in while on the pitch, then goals and assists.
 *   MVP, Man of the Match   points as in Fantasy Premier League, see `ratingOf`.
 */

export type PlayerAward = Exclude<AwardKind, "winner" | "runner-up">;

export interface AwardFigures extends PlayerStats {
  position: Position;
  /**
   * Matches in which the team let in no goal at all, for whoever was on for at least half of the playing time.
   * A goalkeeper (by position) who kept goal gets it only as the one who was in goal longest.
   */
  cleanSheets: number;
  /** Goals let in while on the pitch. */
  conceded: number;
  /**
   * For time spent in goal. A clean sheet goes to one goalkeeper a match, the one in goal longest, and only if the team
   * let in no goal at all. Null for a player who never kept goal.
   */
  inGoal: { minutes: number; cleanSheets: number; letIn: number } | null;
  /** Fantasy Premier League points. */
  rating: number;
}

interface Spell { ms: number; letIn: number }

/** For every player of one match: time and goals let in, on the pitch and in goal. */
function defending(match: Match, lineups: LineupEntry[], events: MatchEvent[], nowMs: number) {
  const time = playingTime(match, nowMs);
  const pitch = new Map<string, Spell>();
  const goal = new Map<string, Spell>();
  const on = new Map<string, { teamId: number; from: number }>();
  /** Who is in goal, and since when. */
  const keepers = new Map<number, { playerId: string; from: number }>();
  /** Everyone who kept goal, by team, the starter first. */
  const kept = new Map<number, Set<string>>();
  const beatenTeams = new Set<number>();
  const add = (to: Map<string, Spell>, id: string, ms: number, letIn: number) => {
    const spell = to.get(id) ?? { ms: 0, letIn: 0 };
    to.set(id, { ms: spell.ms + Math.max(0, ms), letIn: spell.letIn + letIn });
  };
  const inGoal = (teamId: number, playerId: string | null, at: number) => {
    const old = keepers.get(teamId);
    if (old) add(goal, old.playerId, at - old.from, 0);
    keepers.delete(teamId);
    if (playerId === null) return;
    keepers.set(teamId, { playerId, from: at });
    kept.set(teamId, (kept.get(teamId) ?? new Set()).add(playerId));
    add(goal, playerId, 0, 0);
  };

  // Who came on and went off, by event, so that goals can be laid beside it below.
  const changes = new Map<MatchEvent | null, { playerId: string; teamId: number; on: boolean }[]>();
  replayPitch(match, lineups, events, (playerId, teamId, isOn, event) =>
    changes.set(event, [...(changes.get(event) ?? []), { playerId, teamId, on: isOn }]));
  const keeperChanges = new Map<MatchEvent | null, { teamId: number; playerId: string | null }[]>();
  replayKeepers(match, lineups, events, (teamId, playerId, event) =>
    keeperChanges.set(event, [...(keeperChanges.get(event) ?? []), { teamId, playerId }]));
  const apply = (event: MatchEvent | null, at: number) => {
    for (const c of changes.get(event) ?? []) {
      if (c.on) on.set(c.playerId, { teamId: c.teamId, from: at });
      else {
        add(pitch, c.playerId, at - (on.get(c.playerId)?.from ?? at), 0);
        on.delete(c.playerId);
      }
    }
    for (const k of keeperChanges.get(event) ?? []) inGoal(k.teamId, k.playerId, at);
  };
  apply(null, 0);
  for (const e of inOrder(countedEvents(match, events))) {
    apply(e, time.at(e));
    const other = e.teamId === match.homeTeamId ? match.awayTeamId : match.homeTeamId;
    const beaten = e.type === "own_goal" ? e.teamId : e.type === "goal" || e.type === "penalty_goal" ? other : null;
    if (beaten === null) continue;
    beatenTeams.add(beaten);
    for (const [playerId, p] of on) if (p.teamId === beaten) add(pitch, playerId, 0, 1);
    const keeper = keepers.get(beaten);
    if (keeper) add(goal, keeper.playerId, 0, 1);
  }
  for (const [playerId, p] of on) add(pitch, playerId, time.total - p.from, 0);
  for (const teamId of [...keepers.keys()]) inGoal(teamId, null, time.total);

  /** Of each team that let nothing in, the player in goal longest. Level on time, the one who was there first. */
  const cleanKeepers = new Set<string>();
  for (const [teamId, players] of kept) {
    if (beatenTeams.has(teamId)) continue;
    const longest = [...players].reduce((a, b) => (goal.get(b)!.ms > goal.get(a)!.ms ? b : a));
    if (goal.get(longest)!.ms > 0) cleanKeepers.add(longest);
  }
  const teams = new Map(lineups.filter((l) => l.matchId === match.id).map((l) => [l.playerId, l.teamId]));
  for (const c of [...changes.values()].flat()) teams.set(c.playerId, c.teamId);
  /** On for at least half of a match in which the team let nothing in. */
  const cleanOnPitch = (playerId: string) => {
    const { ms } = pitch.get(playerId)!;
    return !beatenTeams.has(teams.get(playerId)!) && ms > 0 && ms * 2 >= time.total;
  };
  return { pitch, goal, cleanKeepers, cleanOnPitch };
}

/** Fantasy Premier League points, without the ones it gives for playing time by the clock of an 11-a-side match. */
function ratingOf(f: Omit<AwardFigures, "rating">): number {
  const goal = { GK: 6, DEF: 6, MID: 5, FWD: 4 }[f.position];
  const cleanSheet = { GK: 4, DEF: 4, MID: 1, FWD: 0 }[f.position];
  const conceded = f.position === "GK" || f.position === "DEF" ? f.conceded : 0;
  return f.appearances + f.goals * goal + f.assists * 3 + f.cleanSheets * cleanSheet + Math.floor(f.saves / 3)
    - Math.floor(conceded / 2) - f.yellows - f.reds * 3 - f.ownGoals * 2;
}

/** Everything the awards look at, for every player who took part in `matches`. */
export function awardFigures(
  players: { id: string; position: Position }[], matches: Match[], lineups: LineupEntry[], events: MatchEvent[], nowMs: number,
): Map<string, AwardFigures> {
  const inThese = lineups.filter((l) => matches.some((m) => m.id === l.matchId));
  const positions = new Map(players.map((p) => [p.id, p.position]));
  const totals = new Map<string, Omit<AwardFigures, "rating">>();
  for (const s of playerStats(events, matches, inThese, nowMs)) {
    const position = positions.get(s.playerId);
    if (position) totals.set(s.playerId, { ...s, position, cleanSheets: 0, conceded: 0, inGoal: null });
  }
  const goalMs = new Map<string, number>();
  for (const match of matches) {
    if (match.status === "scheduled" || match.walkoverWinnerId !== null) continue;
    const { pitch, goal, cleanKeepers, cleanOnPitch } = defending(match, inThese, events, nowMs);
    const over = match.status === "finished";
    for (const [playerId, spell] of pitch) {
      const f = totals.get(playerId);
      if (!f) continue;
      f.conceded += spell.letIn;
      const asKeeper = f.position === "GK" && goal.has(playerId);
      if (over && (cleanKeepers.has(playerId) || (!asKeeper && cleanOnPitch(playerId)))) f.cleanSheets++;
    }
    for (const [playerId, spell] of goal) {
      const f = totals.get(playerId);
      if (!f) continue;
      f.inGoal ??= { minutes: 0, cleanSheets: 0, letIn: 0 };
      f.inGoal.letIn += spell.letIn;
      if (over && cleanKeepers.has(playerId)) f.inGoal.cleanSheets++;
      goalMs.set(playerId, (goalMs.get(playerId) ?? 0) + spell.ms);
      f.inGoal.minutes = Math.floor(goalMs.get(playerId)! / 60_000);
    }
  }
  return new Map([...totals].map(([id, f]) => [id, { ...f, rating: ratingOf(f) }]));
}

/** 0 to 100, or null with nothing to save. A keeper is credited with every save they made. */
export const savePct = (f: AwardFigures): number | null =>
  f.inGoal && f.saves + f.inGoal.letIn > 0 ? Math.round((f.saves / (f.saves + f.inGoal.letIn)) * 100) : null;

const perMinute = (goals: number, minutes: number) => goals / Math.max(1, minutes);

/** Bigger is better, the first one that differs decides. */
const STANDARD: Record<PlayerAward, (f: AwardFigures) => number[]> = {
  "golden-boot": (f) => [f.goals, f.assists, -f.minutesPlayed],
  "golden-glove": (f) => f.inGoal ? [f.inGoal.cleanSheets, -perMinute(f.inGoal.letIn, f.inGoal.minutes), savePct(f) ?? 0, f.saves, f.inGoal.minutes] : [],
  playmaker: (f) => [f.assists, -f.minutesPlayed],
  defender: (f) => [f.position === "DEF" ? 1 : 0, f.cleanSheets, -perMinute(f.conceded, f.minutesPlayed), f.goals + f.assists, -(f.yellows + 3 * f.reds), f.minutesPlayed],
  mvp: (f) => [f.rating, f.goals + f.assists, -f.minutesPlayed],
  motm: (f) => [f.rating, f.goals + f.assists, -f.minutesPlayed],
};
/** Without this a player isn't in the running, and has no place in the order. */
const COUNTS: Record<PlayerAward, (f: AwardFigures) => boolean> = {
  "golden-boot": (f) => f.goals > 0,
  "golden-glove": (f) => f.inGoal !== null && f.inGoal.minutes > 0,
  playmaker: (f) => f.assists > 0,
  defender: (f) => f.position === "DEF" && f.minutesPlayed > 0,
  mvp: (f) => f.appearances > 0,
  motm: (f) => f.appearances > 0,
};

/** Best first, with places. Players who can't be separated share one. Whoever isn't in the running is left out. */
export function rankForAward(award: PlayerAward, figures: Iterable<AwardFigures>): { playerId: string; rank: number }[] {
  const compare = (a: AwardFigures, b: AwardFigures) => {
    const [x, y] = [STANDARD[award](a), STANDARD[award](b)];
    const i = x.findIndex((n, k) => Math.abs(n - y[k]!) > 1e-9);
    return i < 0 ? 0 : y[i]! - x[i]!;
  };
  const list = [...figures].filter(COUNTS[award]).sort((a, b) => compare(a, b) || (a.playerId < b.playerId ? -1 : 1));
  let rank = 1;
  return list.map((f, i) => {
    if (i > 0 && compare(list[i - 1]!, f) !== 0) rank = i + 1;
    return { playerId: f.playerId, rank };
  });
}
