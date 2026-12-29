import "server-only";
import type { ConsoleState, ListState } from "@/components/console/types";
import { loadTournament, toEvent, toLineupEntry, toMatch, toPlayer, toTeam } from "@/lib/server/data";
import { db } from "@/lib/server/db";
import { AppError } from "@/lib/server/errors";
import { openDueGambles, type StoredGamble } from "@/lib/server/gambles";
import { assertRole, type AppUser } from "@/lib/server/roles";
import { computeSchedule, matchScore } from "@/lib/tournament";
import { gambleStates } from "@/lib/tournament/gamble-score";
import type { LineupEntry } from "@/lib/types";

async function rows<T>(what: string, query: PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const { data, error } = await query;
  if (error) throw new Error(`Could not load ${what}: ${error.message}`);
  return data ?? [];
}

/** One match only, because every open console asks for this every two seconds. */
export async function loadConsoleState(user: AppUser | null, matchId: number): Promise<ConsoleState> {
  assertRole(user, "admin");
  const matches = (await rows("matches", db().from("matches").select("*").order("id"))).map(toMatch);
  const match = matches.find((m) => m.id === matchId);
  if (!match) throw new AppError("match_not_found");
  const teamIds = [match.homeTeamId, match.awayTeamId].filter((id) => id !== null);

  const [teams, players, lineups, events, gambles] = await Promise.all([
    rows("teams", db().from("teams").select("*").order("id")),
    rows("players", db().from("players").select("*").in("team_id", teamIds).order("jersey_no").order("id")),
    rows("line-ups", db().from("lineups").select("*").in("team_id", teamIds).order("player_id")),
    rows("events", db().from("match_events").select("*").eq("match_id", matchId).order("half").order("clock_ms").order("created_at").order("id")),
    rows("gambles", db().from("gambles").select("id, match_id, team_id, locked_at, opened_at, opened_pick, voided_at")
      .eq("match_id", matchId).is("voided_at", null)),
  ]);

  // Until half time only opened ones may leave the server: which match a sealed gamble is on is private.
  const current = await openDueGambles(gambles as StoredGamble[], () => match.status);
  const opened = current.filter((g) => g.opened_at);

  const entries = lineups.map(toLineupEntry);
  // Any group match may be played first, so the last one is the latest to kick off, and only then the number before.
  const earlier = [
    ...matches.filter((m) => m.h1StartedAt !== null).sort((a, b) => Date.parse(b.h1StartedAt!) - Date.parse(a.h1StartedAt!)),
    ...matches.filter((m) => m.h1StartedAt === null && m.id < matchId).reverse(),
  ].filter((m) => m.id !== matchId);
  const previousLineups = match.status !== "scheduled" ? [] : teamIds.flatMap((teamId): LineupEntry[] => {
    const own = entries.filter((l) => l.teamId === teamId);
    const last = earlier.find((m) => own.some((l) => l.matchId === m.id));
    return own.filter((l) => l.matchId === last?.id);
  });
  const live = matches.find((m) => m.status !== "scheduled" && m.status !== "finished");

  return {
    match,
    teams: teamIds.flatMap((id) => teams.filter((t) => t.id === id)).map(toTeam),
    otherTeams: teams.filter((t) => !teamIds.includes(t.id)).map(toTeam),
    players: players.filter((p) => !p.removed_at).map(toPlayer),
    removedPlayers: players.filter((p) => p.removed_at).map(toPlayer),
    lineups: entries.filter((l) => l.matchId === matchId),
    events: events.map(toEvent),
    openedGambles: opened.map((g) => ({
      matchId: g.match_id, teamId: g.team_id, pick: g.opened_pick!, openedAt: new Date(g.opened_at!).toISOString(),
    })),
    sealedTeamIds: match.status === "half_time" ? current.filter((g) => !g.opened_at).map((g) => g.team_id) : null,
    previousLineups,
    otherLiveMatchId: live && live.id !== matchId ? live.id : null,
    nextMatchId: matches.find((m) => m.status === "scheduled" && m.id !== matchId)?.id ?? null,
    serverNow: new Date().toISOString(), // last, so it is as fresh as possible when it arrives
  };
}

export async function loadListState(user: AppUser | null): Promise<ListState> {
  assertRole(user, "admin");
  const tournament = await loadTournament();
  const { teams, matches, events } = tournament;
  const now = new Date();
  return {
    serverNow: now.toISOString(),
    teams,
    matches,
    scores: Object.fromEntries(matches.map((m) => [m.id, matchScore(m, events)])),
    schedule: computeSchedule(matches, now.getTime()),
    gambles: gambleStates({ ...tournament, events: events.filter((e) => !e.voided) }),
  };
}
