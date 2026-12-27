import "server-only";
import { cache } from "react";
import { computeSchedule, computeStandings, matchScore } from "@/lib/tournament";
import { gambleStates } from "@/lib/tournament/gamble-score";
import type { LiveSnapshot, Match } from "@/lib/types";
import { loadTournament, type TournamentData } from "./data";

const LIVE = new Set<Match["status"]>(["first_half", "half_time", "second_half", "penalties"]);

/** Everything viewers may see. Voided events are left out, and so are the match and pick of sealed gambles. */
export function buildSnapshot(data: TournamentData, nowMs: number): LiveSnapshot {
  const events = data.events.filter((e) => !e.voided);
  const names = new Map([...data.removedPlayers, ...data.players].map((p) => [p.id, p.name]));
  const nameOf = (id: string | null) => (id ? (names.get(id) ?? null) : null);
  const current =
    data.matches.find((m) => LIVE.has(m.status)) ??
    data.matches
      .filter((m) => m.status === "finished")
      .sort((a, b) => Date.parse(b.finishedAt ?? b.plannedAt) - Date.parse(a.finishedAt ?? a.plannedAt))[0];

  return {
    serverNow: new Date(nowMs).toISOString(),
    teams: data.teams,
    matches: data.matches,
    scores: Object.fromEntries(data.matches.map((m) => [m.id, matchScore(m, events)])),
    schedule: computeSchedule(data.matches, nowMs),
    standings: computeStandings({ teams: data.teams, matches: data.matches, events, gambles: data.gambles, tosses: data.tosses }),
    current: current
      ? {
          matchId: current.id,
          events: events
            .filter((e) => e.matchId === current.id)
            .map((e) => ({ ...e, playerName: nameOf(e.playerId), relatedPlayerName: nameOf(e.relatedPlayerId) })),
        }
      : null,
    openedGambles: data.openedGambles,
    gambles: gambleStates({ ...data, events }),
  };
}

const FRESH_MS = 1000;
let shared: { at: number; data: Promise<TournamentData> } | null = null;

/**
 * Tournament data at most a second old, shared by every request on this server, so a crowd of viewers
 * costs one set of queries. Only for public pages: the console needs its own changes back at once.
 */
export const loadPublicTournament = cache((): Promise<TournamentData> => {
  const now = Date.now();
  if (!shared || now - shared.at > FRESH_MS) {
    const entry = { at: now, data: loadTournament() };
    shared = entry;
    // A failure must not be served to the next request.
    entry.data.catch(() => {
      if (shared === entry) shared = null;
    });
  }
  return shared.data;
});

export const getSnapshot = async (): Promise<LiveSnapshot> => buildSnapshot(await loadPublicTournament(), Date.now());
