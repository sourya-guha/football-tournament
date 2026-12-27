import { heldBy, type NewQueueItem, type QueueItem, type QueueKind } from "@/lib/offline/queue";
import { matchScore } from "@/lib/tournament";
import type { EventType, Match, MatchEvent, MatchStatus } from "@/lib/types";

/** The fields an organizer can choose or correct. */
export type EventFields = Pick<MatchEvent, "teamId" | "type" | "playerId" | "relatedPlayerId" | "half" | "clockMs">;

export type ClockKind = "end_first_half" | "start_second_half" | "end_second_half" | "finish_shootout";

const FROM: Record<ClockKind, MatchStatus> = {
  end_first_half: "first_half",
  start_second_half: "half_time",
  end_second_half: "second_half",
  finish_shootout: "penalties",
};
const ORDER: MatchStatus[] = ["scheduled", "first_half", "half_time", "second_half", "penalties", "finished"];

export const isClockKind = (kind: QueueKind): kind is ClockKind => kind in FROM;

/** True when the match is already past this change, so someone else made it first. */
export const alreadyDone = (kind: ClockKind, status: MatchStatus) => ORDER.indexOf(status) > ORDER.indexOf(FROM[kind]);

export function fieldsOf(e: MatchEvent): EventFields {
  const { teamId, type, playerId, relatedPlayerId, half, clockMs } = e;
  return { teamId, type, playerId, relatedPlayerId, half, clockMs };
}

export const recordItem = (event: MatchEvent): NewQueueItem => ({
  kind: "record_event",
  matchId: event.matchId,
  payload: { eventId: event.id, ...fieldsOf(event), occurredAt: event.occurredAt },
});

/** The same rule the database follows: a level knockout goes to penalties. */
function advance(kind: ClockKind, match: Match, events: MatchEvent[], at: string): Match {
  const next = { ...match, version: match.version + 1 };
  switch (kind) {
    case "end_first_half":
      return { ...next, status: "half_time", h1EndedAt: at };
    case "start_second_half":
      return { ...next, status: "second_half", h2StartedAt: at };
    case "end_second_half": {
      const { home, away } = matchScore(match, events);
      return match.stage !== "group" && home === away
        ? { ...next, status: "penalties", h2EndedAt: at }
        : { ...next, status: "finished", h2EndedAt: at, finishedAt: at };
    }
    case "finish_shootout":
      return { ...next, status: "finished", finishedAt: at };
  }
}

export interface Merged {
  match: Match;
  /** In playing order, undone ones included. */
  events: MatchEvent[];
  /** Events with something still to send. */
  waiting: ReadonlySet<string>;
}

/**
 * What the screen shows: the server's last answer with this laptop's unsent changes on top. A change is
 * applied only where the server would accept it, so refused items and those held behind them are left out.
 *
 * Each clock change raises `version` by exactly one, here and in the database. So a change queued now
 * carries `merged.match.version`, and is right once the ones ahead of it have been sent.
 */
export function applyQueue(
  server: { match: Match; events: MatchEvent[] },
  items: readonly QueueItem[],
  retryVersions: ReadonlyMap<string, number> = new Map(),
): Merged {
  let match = server.match;
  const byId = new Map(server.events.map((e) => [e.id, e]));
  const waiting = new Set<string>();

  for (const item of items) {
    if (item.matchId !== match.id || item.state === "refused" || heldBy(item, items)) continue;
    if (isClockKind(item.kind)) {
      const payload = item.payload as { expectedVersion: number; occurredAt: string };
      const expected = retryVersions.get(item.id) ?? payload.expectedVersion;
      if (expected === match.version && match.status === FROM[item.kind]) {
        match = advance(item.kind, match, [...byId.values()], payload.occurredAt);
      }
      continue;
    }
    if (item.kind === "set_stoppage") {
      const { half, seconds } = item.payload as unknown as { half: 1 | 2; seconds: number };
      match = { ...match, [half === 1 ? "h1StoppageS" : "h2StoppageS"]: seconds };
      continue;
    }
    const { eventId, ...fields } = item.payload as { eventId: string } & Partial<EventFields> & { occurredAt?: string };
    const known = byId.get(eventId);
    waiting.add(eventId);
    if (item.kind === "record_event") {
      // Already there when the server took it but its answer was lost.
      if (!known) byId.set(eventId, { ...(fields as EventFields & { occurredAt: string }), id: eventId, matchId: match.id, voided: false });
    } else if (known) {
      byId.set(eventId, { ...known, ...(item.kind === "edit_event" ? (fields as EventFields) : { voided: item.kind === "void_event" }) });
    }
  }
  return { match, events: [...byId.values()].sort(inPlayingOrder), waiting };
}

export const isKick = (type: EventType) => type === "shootout_scored" || type === "shootout_missed";

export const inPlayingOrder = (a: MatchEvent, b: MatchEvent) =>
  Number(isKick(a.type)) - Number(isKick(b.type)) ||
  a.half - b.half || a.clockMs - b.clockMs || Date.parse(a.occurredAt) - Date.parse(b.occurredAt);

/** What "Undo last match change" would return to, as the database works it out. Null before kickoff. */
export function undoTarget(m: Match): MatchStatus | null {
  if (m.status === "scheduled") return null;
  if (m.walkoverWinnerId !== null) {
    if (!m.h1StartedAt) return "scheduled";
    if (!m.h1EndedAt) return "first_half";
    if (!m.h2StartedAt) return "half_time";
    return m.h2EndedAt ? "penalties" : "second_half";
  }
  if (m.status === "finished") {
    return m.finishedAt && m.h2EndedAt && Date.parse(m.finishedAt) > Date.parse(m.h2EndedAt) ? "penalties" : "second_half";
  }
  return ORDER[ORDER.indexOf(m.status) - 1] ?? null;
}

const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

/** As the big clock showed it: "09:12", "13:00 +0:40". */
export function eventClock(e: Pick<MatchEvent, "half" | "clockMs">, halfLengthS: number): string {
  const s = Math.floor(e.clockMs / 1000);
  const base = e.half === 2 ? halfLengthS : 0;
  const over = s - halfLengthS;
  return over > 0 ? `${mmss(base + halfLengthS)} +${Math.floor(over / 60)}:${String(over % 60).padStart(2, "0")}` : mmss(base + s);
}

export interface Shootout {
  /** In the order they were taken. */
  home: MatchEvent[];
  away: MatchEvent[];
  homeScore: number;
  awayScore: number;
  /** Team id to kick next. */
  next: number;
  /** Team ahead now. The match can only be finished when there is one. */
  leader: number | null;
  /** The other team can no longer catch up: best of five, then one kick each. */
  decided: boolean;
}

/** `first` is who kicks first until a kick has been taken; after that the kicks say. */
export function shootout(match: Match, events: MatchEvent[], first: number): Shootout {
  const kicks = events.filter((e) => !e.voided && isKick(e.type)).sort(inPlayingOrder);
  const home = kicks.filter((e) => e.teamId === match.homeTeamId);
  const away = kicks.filter((e) => e.teamId === match.awayTeamId);
  const scored = (list: MatchEvent[]) => list.filter((e) => e.type === "shootout_scored").length;
  const homeScore = scored(home);
  const awayScore = scored(away);
  const starter = kicks[0]?.teamId ?? first;
  const [starterKicks, otherKicks] = starter === match.homeTeamId ? [home, away] : [away, home];
  const other = starter === match.homeTeamId ? match.awayTeamId : match.homeTeamId;
  const rounds = Math.max(5, home.length, away.length);
  return {
    home, away, homeScore, awayScore,
    next: starterKicks.length <= otherKicks.length ? starter : (other ?? starter),
    leader: homeScore === awayScore ? null : homeScore > awayScore ? match.homeTeamId : match.awayTeamId,
    decided: homeScore > awayScore + rounds - away.length || awayScore > homeScore + rounds - home.length,
  };
}

