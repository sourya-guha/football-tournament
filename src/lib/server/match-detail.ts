import "server-only";
import type { MatchDetail } from "@/lib/match-detail";
import type { TournamentData } from "./data";

/** Null for an unknown match. Gambles are not here on purpose: opened ones are in the live snapshot. */
export function buildMatchDetail(data: TournamentData, matchId: number, nowMs: number): MatchDetail | null {
  const match = data.matches.find((m) => m.id === matchId);
  if (!match) return null;
  const events = data.events.filter((e) => e.matchId === matchId && !e.voided);
  const lineups = data.lineups.filter((l) => l.matchId === matchId);
  const named = new Set([...lineups.map((l) => l.playerId), ...events.flatMap((e) => [e.playerId, e.relatedPlayerId])]);
  return {
    serverNow: new Date(nowMs).toISOString(),
    matchId, events, lineups,
    players: data.players.filter((p) => p.teamId === match.homeTeamId || p.teamId === match.awayTeamId),
    formerPlayers: data.removedPlayers.filter((p) => named.has(p.id)),
  };
}

/** Match and team ids from the address bar: "7", never "07", "7.0" or "7abc". */
export const parseSmallId = (text: string): number | null => (/^[1-9]\d?$/.test(text) ? Number(text) : null);
