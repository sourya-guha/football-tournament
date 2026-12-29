import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { gambleKey, sealGamble } from "@/lib/gamble/crypto";
import type { AppUser } from "@/lib/server/roles";
import type { EventType, MatchStatus, Pick, Role } from "@/lib/types";
import { pg, sql } from "./db";

export const PASSWORD = "test-password-1";

const clientOptions = { auth: { persistSession: false, autoRefreshToken: false } };
export function anonClient(): SupabaseClient {
  pg(); // loads .env.local and refuses anything that is not local
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, clientOptions);
}
export async function signIn(email: string): Promise<SupabaseClient> {
  const client = anonClient();
  const { error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw error;
  return client;
}

/** Makes the account, or reuses the one from an earlier test, and gives it the role. Password: PASSWORD. */
export async function createUser(role: Role = "viewer", teamId: number | null = null, name?: string): Promise<AppUser> {
  const label = name ?? (role === "captain" ? `captain${teamId}` : role);
  const email = `${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}@test.local`;
  let [profile] = await sql<{ user_id: string }>("select user_id from public.profiles where email = $1", [email]);
  if (!profile) {
    pg();
    const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, clientOptions);
    const { data, error } = await admin.auth.admin.createUser({
      email, password: PASSWORD, email_confirm: true, user_metadata: { full_name: label },
    });
    if (error) throw error;
    profile = { user_id: data.user.id };
  }
  await sql("update public.profiles set role = $2, team_id = $3, email_unchecked = false where user_id = $1", [profile.user_id, role, teamId]);
  return { id: profile.user_id, email, displayName: label, role, teamId };
}

type TeamId = 1 | 2 | 3 | 4 | 5 | 6;
export interface Squad { teamId: number; playerIds: [string, string, string, string, string, string, ...string[]] }
export type Squads = Record<TeamId, Squad>;

/** The first player is the goalkeeper. Jerseys run from 1. A match needs at least 6. */
export async function createSquad(teamId: number, size = 8): Promise<Squad> {
  const playerIds = Array.from({ length: size }, () => randomUUID() as string) as Squad["playerIds"];
  await sql(
    `insert into public.players (id, team_id, name, jersey_no, position, batch_year)
     select id, $2::smallint, 'Player ' || $2::smallint || '-' || n, n, case n when 1 then 'GK' when 2 then 'DEF' when 3 then 'MID' else 'FWD' end, 2022
     from unnest($1::uuid[]) with ordinality as t (id, n)`,
    [playerIds, teamId],
  );
  return { teamId, playerIds };
}

/** Only the teams asked for are present in the result. */
export async function createSquads(teamIds: TeamId[] = [1, 2, 3, 4, 5, 6], size = 8): Promise<Squads> {
  return Object.fromEntries(await Promise.all(teamIds.map(async (id) => [id, await createSquad(id, size)]))) as Squads;
}

/** First 6 start, first keeps goal, the rest sit on the bench. Both teams need a squad. */
export async function createLineups(matchId: number) {
  await sql("delete from public.lineups where match_id = $1", [matchId]);
  await sql(
    `insert into public.lineups (match_id, team_id, player_id, is_starter, is_keeper)
     select $1::smallint, team_id, id, n <= 6, n = 1 from (
       select p.id, p.team_id, row_number() over (partition by p.team_id order by p.jersey_no) n
       from public.players p join public.matches m on m.id = $1::smallint and p.team_id in (m.home_team_id, m.away_team_id)
       where p.removed_at is null) s`,
    [matchId],
  );
}

export interface MatchRow {
  id: number; status: MatchStatus; version: number; home_team_id: number | null; away_team_id: number | null;
  h1_started_at: Date | null; h1_ended_at: Date | null; h2_started_at: Date | null; h2_ended_at: Date | null;
  golden_started_at: Date | null; golden_ended_at: Date | null; finished_at: Date | null; walkover_winner_id: number | null;
}
export async function getMatch(matchId: number): Promise<MatchRow> {
  const [row] = await sql<MatchRow>("select * from public.matches where id = $1", [matchId]);
  if (!row) throw new Error(`No match ${matchId}`);
  return row;
}

export async function addEvents(matchId: number, teamId: number, type: EventType, count: number, admin: AppUser, half: 1 | 2 = 1) {
  for (let i = 0; i < count; i++) {
    await sql("select public.record_event($1, $2, $3, $4, null, null, $5, $6, now(), $7)",
      [randomUUID(), matchId, teamId, type, half, 1000 * (i + 1), admin.id]);
  }
}

export interface PlayOptions { home?: number; away?: number; shootoutHome?: number; shootoutAway?: number }

/**
 * Takes a scheduled match forward to `to`, scoring the goals in the first half. Needs squads; makes the
 * line-ups. A level knockout played to `finished` needs shootout scores that differ. A level knockout goes through its
 * Golden Period without a goal.
 */
export async function playMatch(matchId: number, to: Exclude<MatchStatus, "scheduled">, admin: AppUser, score: PlayOptions = {}): Promise<MatchRow> {
  await createLineups(matchId);
  const step = (fn: string, extra = "") =>
    sql(`select public.${fn}($1, (select version from public.matches where id = $1), $2${extra})`, [matchId, admin.id]);
  await step("start_match", ", true");
  let m = await getMatch(matchId);
  await addEvents(matchId, m.home_team_id!, "goal", score.home ?? 0, admin);
  await addEvents(matchId, m.away_team_id!, "goal", score.away ?? 0, admin);
  if (to === "first_half") return getMatch(matchId);
  await step("end_first_half");
  if (to === "half_time") return getMatch(matchId);
  await step("start_second_half");
  if (to === "second_half") return getMatch(matchId);
  await step("end_second_half");
  m = await getMatch(matchId);
  if (m.status === "second_half") {
    await step("start_golden");
    await step("end_golden");
    m = await getMatch(matchId);
  }
  if (m.status === "penalties" && to === "finished") {
    await addEvents(matchId, m.home_team_id!, "shootout_scored", score.shootoutHome ?? 0, admin, 2);
    await addEvents(matchId, m.away_team_id!, "shootout_scored", score.shootoutAway ?? 0, admin, 2);
    await step("finish_shootout");
    m = await getMatch(matchId);
  }
  if (m.status !== to) throw new Error(`Match ${matchId} ended as ${m.status}, not ${to}`);
  return m;
}

/** All 9 group matches, home side winning 1-0 unless `scores` says otherwise. */
export async function playGroupStage(admin: AppUser, scores: Record<number, PlayOptions> = {}) {
  for (let id = 1; id <= 9; id++) await playMatch(id, "finished", admin, scores[id] ?? { home: 1 });
}

/** Seals a gamble without its captain. Place it before the match starts, so that the start locks it. */
export async function placeGamble(matchId: number, teamId: number, pick: Pick) {
  pg(); // loads .env.local
  const sealed = sealGamble({ matchId, teamId, key: gambleKey() }, pick);
  await sql("insert into public.gambles (match_id, team_id, ciphertext, salt, iv) values ($1, $2, $3, $4, $5)",
    [matchId, teamId, sealed.ciphertext, sealed.salt, sealed.iv]);
  return sealed;
}
