import type { LiveSnapshot, Match, MatchEvent, Player, ScheduleEntry, Team } from "@/lib/types";
import { resolveBracket } from "@/lib/tournament/bracket";

export type Score = LiveSnapshot["scores"][number];
/** Matches, scores and expected times: the part of the snapshot that most views need. */
export type DayData = Pick<LiveSnapshot, "teams" | "matches" | "scores" | "schedule">;

/** The tabs a match link can open with `?tab=`. */
export const MATCH_TABS = ["lineups", "stats", "players", "events"] as const;
export type MatchTab = (typeof MATCH_TABS)[number];

export const isLive = (m: Match) => m.status !== "scheduled" && m.status !== "finished";
export const inOrder = (matches: Match[]) => [...matches].sort((a, b) => a.id - b.id);

export function teamOf(teams: Team[], id: number | null | undefined): Team | null {
  return teams.find((t) => t.id === id) ?? null;
}

export function expectedAt(match: Match, schedule: ScheduleEntry[]): string {
  return schedule.find((s) => s.matchId === match.id)?.expectedAt ?? match.plannedAt;
}

/** Null for a draw, and until the match is finished. */
export function winnerOf(match: Match, score: Score | undefined): number | null {
  if (match.status !== "finished") return null;
  if (match.walkoverWinnerId !== null) return match.walkoverWinnerId;
  if (!score) return null;
  const margin = score.home - score.away || (match.stage === "group" ? 0 : score.shootoutHome - score.shootoutAway);
  return margin === 0 ? null : margin > 0 ? match.homeTeamId : match.awayTeamId;
}

/** Pass to ScoreDigits: null unless there was a shootout. */
export function shootoutOf(score: Score | undefined): { home: number; away: number } | null {
  return score && score.shootoutHome + score.shootoutAway > 0 ? { home: score.shootoutHome, away: score.shootoutAway } : null;
}

export type Outcome = "W" | "D" | "L";

export function outcomeFor(teamId: number, match: Match, score: Score | undefined): Outcome | null {
  if (match.status !== "finished") return null;
  const winner = winnerOf(match, score);
  return winner === null ? "D" : winner === teamId ? "W" : "L";
}

export interface KnockoutSlot {
  matchId: number;
  match: Match | null;
  homeTeamId: number | null;
  awayTeamId: number | null;
  homeLabel: string;
  awayLabel: string;
  winnerId: number | null;
}

/**
 * Qualifier 1, Eliminator, Qualifier 2, Final. A team appears once an admin has confirmed it,
 * or once the match that decides it is finished; never as a guess from an unfinished table.
 */
export function knockoutSlots(matches: Match[], scores: LiveSnapshot["scores"]): KnockoutSlot[] {
  const find = (id: number) => matches.find((m) => m.id === id) ?? null;
  const winner = (id: number) => {
    const m = find(id);
    return m ? winnerOf(m, scores[id]) : null;
  };
  const loser = (id: number) => {
    const m = find(id);
    const won = winner(id);
    return !m || won === null ? null : won === m.homeTeamId ? m.awayTeamId : m.homeTeamId;
  };
  const decided: Record<number, [number | null, number | null]> = { 12: [loser(10), winner(11)], 13: [winner(10), winner(12)] };
  return resolveBracket(null, matches, []).matches.map((slot) => {
    const match = find(slot.matchId);
    const [home, away] = decided[slot.matchId] ?? [null, null];
    return {
      matchId: slot.matchId, match, homeLabel: slot.homeLabel, awayLabel: slot.awayLabel,
      homeTeamId: match?.homeTeamId ?? home, awayTeamId: match?.awayTeamId ?? away, winnerId: winner(slot.matchId),
    };
  });
}

/** Both sides of any match, with the words to show while a knockout place is open. */
export function sidesOf(match: Match, { teams, matches, scores }: Pick<DayData, "teams" | "matches" | "scores">) {
  const slot = match.stage === "group" ? undefined : knockoutSlots(matches, scores).find((s) => s.matchId === match.id);
  return {
    home: teamOf(teams, match.homeTeamId ?? slot?.homeTeamId),
    away: teamOf(teams, match.awayTeamId ?? slot?.awayTeamId),
    homePlaceholder: slot?.homeLabel ?? "To be decided",
    awayPlaceholder: slot?.awayLabel ?? "To be decided",
  };
}

export type DayItem = { kind: "match"; match: Match } | { kind: "break"; label: string; startsAt: string; minutes: number };

/** The day in order. Unnamed gaps before late knockouts are changeovers, not breaks. */
export function dayItems(matches: Match[], schedule: ScheduleEntry[]): DayItem[] {
  return inOrder(matches).flatMap((match): DayItem[] => {
    if (match.breakBeforeMin <= 0 || !match.breakLabel) return [{ kind: "match", match }];
    const startsAt = new Date(Date.parse(expectedAt(match, schedule)) - match.breakBeforeMin * 60_000).toISOString();
    return [{ kind: "break", label: match.breakLabel, startsAt, minutes: match.breakBeforeMin }, { kind: "match", match }];
  });
}

export function ordinal(n: number): string {
  const suffix = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th");
  return `${n}${suffix}`;
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `\u2212${-n}` : "0");

/** "2 minutes ago". */
export function ageText(ms: number): string {
  const min = Math.floor(ms / 60_000);
  if (min < 1) return "less than a minute ago";
  if (min < 60) return `${plural(min, "minute")} ago`;
  return `${plural(Math.floor(min / 60), "hour")} ago`;
}

export function countdownParts(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { days: Math.floor(s / 86_400), hours: Math.floor(s / 3600) % 24, minutes: Math.floor(s / 60) % 60, seconds: s % 60 };
}

const day = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Kolkata" });
/** "Friday 1 January", always in Indian time. */
export const formatDay = (iso: string) => day.format(new Date(iso)).replace(",", "");

export const POSITIONS: Record<Player["position"], string> = { GK: "Goalkeeper", DEF: "Defender", MID: "Midfielder", FWD: "Forward" };
const SQUAD_ROLES = { captain: "Captain", vice: "Vice-captain" };
/** "Midfielder", or "Captain, midfielder". */
export const rolesOf = (p: Pick<Player, "position" | "squadRole">) =>
  p.squadRole ? `${SQUAD_ROLES[p.squadRole]}, ${POSITIONS[p.position].toLowerCase()}` : POSITIONS[p.position];

/** Fills in names, for events that did not come from the snapshot. Include removed players. */
export function withNames(events: MatchEvent[], players: Player[]) {
  const names = new Map(players.map((p) => [p.id, p.name]));
  const name = (id: string | null) => (id === null ? null : (names.get(id) ?? null));
  return events.map((e) => ({ ...e, playerName: name(e.playerId), relatedPlayerName: name(e.relatedPlayerId) }));
}
