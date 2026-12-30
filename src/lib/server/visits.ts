import "server-only";
import { z } from "zod";
import { gambleStates } from "@/lib/tournament/gamble-score";
import type { GambleState, Team } from "@/lib/types";
import type { TournamentData } from "./data";
import { db, rpc } from "./db";
import { attempt, type ServerResult } from "./errors";
import { uuid } from "./inputs";
import { assertRole, type AppUser } from "./roles";

type User = AppUser | null;

const WATCHING_MS = 2 * 60_000; // an open page reports every minute
const PAGE = /^\/(table|matches|teams|leaders|gallery|organizers|awards|awards\/(winner|runner-up|mvp|golden-boot|golden-glove|playmaker|defender|motm)|matches\/([1-9]|1[0-3])|teams\/[1-6]|players\/[0-9a-f-]{36})?$/;

const visitInput = z.strictObject({ visitor: uuid, phone: z.boolean(), path: z.string().regex(PAGE).nullable() });
export const recordVisit = (input: unknown): Promise<ServerResult> =>
  attempt(async () => {
    const i = visitInput.parse(input);
    await rpc("record_visit", { p_visitor: i.visitor, p_is_phone: i.phone, p_path: i.path });
    return undefined;
  });

export interface VisitSummary {
  watchingNow: number;
  visitors: number;
  phones: number;
  /** Most viewed first. */
  pages: { path: string; views: number }[];
}

export const visitSummary = (user: User): Promise<ServerResult<VisitSummary>> =>
  attempt(async () => {
    assertRole(user, "admin");
    const count = () => db().from("site_visitors").select("id", { count: "exact", head: true });
    const [now, all, phones, pages] = await Promise.all([
      count().gt("last_seen", new Date(Date.now() - WATCHING_MS).toISOString()), count(), count().eq("is_phone", true),
      db().from("page_counts").select("path, views").order("views", { ascending: false }).order("path").limit(10),
    ]);
    const error = now.error ?? all.error ?? phones.error ?? pages.error;
    if (error) throw new Error(`Could not load visits: ${error.message}`);
    return { watchingNow: now.count ?? 0, visitors: all.count ?? 0, phones: phones.count ?? 0, pages: pages.data ?? [] };
  });

export interface CaptainCheck {
  team: Team;
  /** Null until an admin gives someone the captain role for this team. */
  captain: { name: string; lastSeenAt: string | null } | null;
  players: number;
  hasKeeper: boolean;
  photos: number;
  gamble: GambleState;
}

export const captainChecks = (user: User, tournament: TournamentData): Promise<ServerResult<CaptainCheck[]>> =>
  attempt(async () => {
    assertRole(user, "admin");
    const { teams, players } = tournament;
    const gambles = gambleStates({ ...tournament, events: tournament.events.filter((e) => !e.voided) });
    const { data, error } = await db().from("profiles").select("team_id, display_name, email, last_seen_at").eq("role", "captain");
    if (error) throw new Error(`Could not load captains: ${error.message}`);
    return teams.map((team) => {
      const squad = players.filter((p) => p.teamId === team.id);
      const account = data.find((p) => p.team_id === team.id);
      return {
        team,
        captain: account ? { name: account.display_name || account.email, lastSeenAt: account.last_seen_at } : null,
        players: squad.length,
        hasKeeper: squad.some((p) => p.position === "GK"),
        photos: squad.filter((p) => p.photoUrl).length,
        gamble: gambles.find((g) => g.teamId === team.id)!,
      };
    });
  });

export interface SiteHealth {
  databaseMs: number;
  /** When the site last made a backup by itself, or an admin downloaded one. */
  lastBackupAt: string | null;
  finishedSinceBackup: number;
  lastEventAt: string | null;
}

export const siteHealth = (user: User, { matches }: TournamentData): Promise<ServerResult<SiteHealth>> =>
  attempt(async () => {
    assertRole(user, "admin");
    const start = performance.now();
    const [backup, event] = await Promise.all([
      db().from("audit_log").select("at").in("action", ["save_backup", "auto_backup"]).order("id", { ascending: false }).limit(1).maybeSingle(),
      db().from("match_events").select("created_at").order("created_at", { ascending: false }).limit(1).maybeSingle(),
    ]);
    const databaseMs = Math.round(performance.now() - start);
    const error = backup.error ?? event.error;
    if (error) throw new Error(`Could not check the site: ${error.message}`);
    const lastBackupAt: string | null = backup.data?.at ?? null;
    const since = lastBackupAt ? Date.parse(lastBackupAt) : 0;
    return {
      databaseMs, lastBackupAt, lastEventAt: event.data?.created_at ?? null,
      finishedSinceBackup: matches.filter((m) => m.finishedAt && Date.parse(m.finishedAt) > since).length,
    };
  });

/** Never stops the page from opening. */
export async function noteCaptainVisit(user: AppUser): Promise<void> {
  const { error } = await db().from("profiles").update({ last_seen_at: new Date().toISOString() }).eq("user_id", user.id);
  if (error) console.error(`Could not note a captain's visit: ${error.message}`);
}
