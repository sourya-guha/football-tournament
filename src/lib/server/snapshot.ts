import "server-only";
import { cache } from "react";
import { computeSchedule, computeStandings, matchScore } from "@/lib/tournament";
import { gambleStates } from "@/lib/tournament/gamble-score";
import type { LiveSnapshot, Match } from "@/lib/types";
import { loadTournament, type TournamentData } from "./data";
import { currentVersion, readVersion } from "./live-version";

const LIVE = new Set<Match["status"]>(["first_half", "half_time", "second_half", "penalties"]);

/**
 * Everything viewers may see. Voided events are left out, and so are the match and pick of sealed gambles. Of an opened
 * one viewers learn only that it is open: the admins announce it on the ground, and the site shows it at full time.
 */
export function buildSnapshot(data: TournamentData, nowMs: number): LiveSnapshot {
  const events = data.events.filter((e) => !e.voided);
  const names = new Map([...data.removedPlayers, ...data.players].map((p) => [p.id, p.name]));
  const over = new Set(data.matches.filter((m) => m.status === "finished").map((m) => m.id));
  const openedGambles = data.openedGambles.filter((g) => over.has(g.matchId));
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
    openedGambles,
    gambles: gambleStates({ ...data, events }).map((g) => (openedGambles.some((o) => o.teamId === g.teamId) ? g : { ...g, pick: null })),
  };
}

const FRESH_MS = 1000;
interface Load {
  at: number;
  /** Read before the data, so the data is at least this new. Null if unknown: pages must work without it. */
  version: Promise<number | null>;
  data: Promise<TournamentData>;
}
let shared: Load | null = null;

/** `floor` is a version the database is already known to have reached. */
function startLoad(floor: number | null = null): Load {
  const version = readVersion().catch((e) => {
    console.error(e instanceof Error ? e.message : "Could not read the live version");
    return floor;
  });
  const load: Load = { at: Date.now(), version, data: version.then(() => loadTournament()) };
  shared = load;
  // A failure must not be served to the next request.
  load.data.catch(() => {
    if (shared === load) shared = null;
  });
  return load;
}
const recentLoad = (): Load => (shared && Date.now() - shared.at <= FRESH_MS ? shared : startLoad());
/** One page always works from one load. */
const pageLoad = cache(recentLoad);

/**
 * Tournament data at most a second old, shared by every request on this server, so a crowd of viewers
 * costs one set of queries. Only for public pages: the console needs its own changes back at once.
 */
export const loadPublicTournament = (): Promise<TournamentData> => pageLoad().data;

/** The version this page is drawn from, for RefreshOnChange. Null if unknown. */
export const pageVersion = (): Promise<number | null> => pageLoad().version;

export type PublicSnapshot = LiveSnapshot & { version?: number };
const snapshotOf = async (load: Load): Promise<PublicSnapshot> =>
  ({ ...buildSnapshot(await load.data, Date.now()), version: (await load.version) ?? undefined });

export const getSnapshot = (): Promise<PublicSnapshot> => snapshotOf(pageLoad());

/** Never older than `version`. Null if the database has not reached it, so a made-up one costs one small shared read. */
async function loadSince(version: number): Promise<Load | null> {
  let load = recentLoad();
  while (((await load.version) ?? 0) < version) {
    if (load === shared) {
      const reached = await currentVersion();
      if (reached < version) return null;
      // Others may have waited for the same thing: only the first starts a new load.
      load = shared === load || !shared ? startLoad(reached) : shared;
    } else load = shared ?? startLoad();
  }
  return load;
}
export const getSnapshotSince = async (version: number): Promise<PublicSnapshot | null> => {
  const load = await loadSince(version);
  return load && snapshotOf(load);
};
/** The data itself, for what isn't in the snapshot. Without a version, whatever is at most a second old. */
export async function publicTournamentSince(version: number | null): Promise<{ data: TournamentData; version: number | null } | null> {
  const load = version === null ? pageLoad() : await loadSince(version);
  return load && { data: await load.data, version: await load.version };
}
