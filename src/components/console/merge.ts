import { heldBy, type NewQueueItem, type QueueItem, type QueueKind } from "@/lib/offline/queue";
import { goldenFromMs, matchScore, stageOf, type MatchStage } from "@/lib/tournament";
import type { EventType, Match, MatchEvent } from "@/lib/types";

/** The fields an admin can choose or correct. */
export type EventFields = Pick<MatchEvent, "teamId" | "type" | "playerId" | "relatedPlayerId" | "half" | "clockMs">;

export type ClockKind = "end_first_half" | "start_second_half" | "end_second_half" | "start_golden" | "end_golden" | "finish_shootout";

const FROM: Record<ClockKind, MatchStage> = {
  end_first_half: "first_half",
  start_second_half: "half_time",
  end_second_half: "second_half",
  start_golden: "golden_wait",
  end_golden: "golden",
  finish_shootout: "penalties",
};
const ORDER: MatchStage[] = ["scheduled", "first_half", "half_time", "second_half", "golden_wait", "golden", "penalties", "finished"];

export const isClockKind = (kind: QueueKind): kind is ClockKind => kind in FROM;

/** True when the match is already past this change, so someone else made it first. */
export const alreadyDone = (kind: ClockKind, stage: MatchStage) => ORDER.indexOf(stage) > ORDER.indexOf(FROM[kind]);

export function fieldsOf(e: MatchEvent): EventFields {
  const { teamId, type, playerId, relatedPlayerId, half, clockMs } = e;
  return { teamId, type, playerId, relatedPlayerId, half, clockMs };
}

export const recordItem = (event: MatchEvent): NewQueueItem => ({
  kind: "record_event",
  matchId: event.matchId,
  payload: { eventId: event.id, ...fieldsOf(event), occurredAt: event.occurredAt },
});

const isLevel = (match: Match, events: MatchEvent[]) => {
  const { home, away } = matchScore(match, events);
  return home === away;
};

/** Whether the match is at the right point for this change, by the database's rules. */
function fits(kind: ClockKind, match: Match, events: MatchEvent[]): boolean {
  const stage = stageOf(match);
  if (kind === "start_golden") return stage === "golden_wait" && isLevel(match, events);
  // A correction after full time can settle the match without a Golden Period.
  if (kind === "end_golden" && stage === "golden_wait") return !isLevel(match, events);
  return stage === FROM[kind];
}

/** The same rule the database follows: a level knockout has a Golden Period, and then penalties. */
function advance(kind: ClockKind, match: Match, events: MatchEvent[], at: string): Match {
  const next = { ...match, version: match.version + 1 };
  switch (kind) {
    case "end_first_half":
      return { ...next, status: "half_time", h1EndedAt: at };
    case "start_second_half":
      return { ...next, status: "second_half", h2StartedAt: at };
    case "end_second_half":
      return match.stage !== "group" && isLevel(match, events)
        ? { ...next, h2EndedAt: at }
        : { ...next, status: "finished", h2EndedAt: at, finishedAt: at };
    case "start_golden":
      return { ...next, goldenStartedAt: at };
    case "end_golden":
      if (!match.goldenStartedAt) return { ...next, status: "finished", finishedAt: match.h2EndedAt };
      return isLevel(match, events)
        ? { ...next, status: "penalties", goldenEndedAt: at }
        : { ...next, status: "finished", goldenEndedAt: at, finishedAt: at };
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
      if (expected === match.version && fits(item.kind, match, [...byId.values()])) {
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
export function undoTarget(m: Match): MatchStage | null {
  if (m.status === "scheduled") return null;
  if (m.walkoverWinnerId !== null) {
    if (!m.h1StartedAt) return "scheduled";
    if (!m.h1EndedAt) return "first_half";
    if (!m.h2StartedAt) return "half_time";
    return m.goldenEndedAt ? "penalties" : stageOf({ ...m, status: "second_half" });
  }
  if (m.status === "finished") {
    const playedUntil = m.goldenEndedAt ?? m.h2EndedAt;
    if (m.finishedAt && playedUntil && Date.parse(m.finishedAt) > Date.parse(playedUntil)) return "penalties";
    return m.goldenEndedAt ? "golden" : "second_half";
  }
  // Shootouts from before there was a Golden Period went back to the second half.
  if (m.status === "penalties" && !m.goldenEndedAt) return "second_half";
  return ORDER[ORDER.indexOf(stageOf(m)) - 1] ?? null;
}

const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

/** As the big clock showed it: "09:12", "13:00 +0:40", or "Golden 0:45". */
export function eventClock(e: Pick<MatchEvent, "half" | "clockMs">, match: Match): string {
  const { halfLengthS } = match;
  const golden = e.half === 2 ? Math.floor((e.clockMs - goldenFromMs(match)) / 1000) : -1;
  if (golden >= 0) return `Golden ${Math.floor(golden / 60)}:${String(golden % 60).padStart(2, "0")}`;
  const s = Math.floor(e.clockMs / 1000);
  const base = e.half === 2 ? halfLengthS : 0;
  const over = s - halfLengthS;
  return over > 0 ? `${mmss(base + halfLengthS)} +${Math.floor(over / 60)}:${String(over % 60).padStart(2, "0")}` : mmss(base + s);
}

/** The playing rules: three kicks each, then one each until somebody misses. */
export const KICKS_EACH = 3;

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
  /** The other team can no longer catch up: best of three, then one kick each. */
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
  const rounds = Math.max(KICKS_EACH, home.length, away.length);
  return {
    home, away, homeScore, awayScore,
    next: starterKicks.length <= otherKicks.length ? starter : (other ?? starter),
    leader: homeScore === awayScore ? null : homeScore > awayScore ? match.homeTeamId : match.awayTeamId,
    decided: homeScore > awayScore + rounds - away.length || awayScore > homeScore + rounds - home.length,
  };
}

