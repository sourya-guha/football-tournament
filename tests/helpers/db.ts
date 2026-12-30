import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Pool } from "pg";

/** Vitest and Playwright do not read .env.local themselves. Values already set win. */
export function loadEnv() {
  let text = "";
  try { text = readFileSync(path.resolve(".env.local"), "utf8"); } catch { /* checked below */ }
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*"?(.*?)"?\s*$/.exec(line);
    if (m?.[1]) process.env[m[1]] ??= m[2];
  }
}

const isLocal = (host: string) => host === "127.0.0.1" || host === "localhost";

/** Tests delete everything, so anything but the local Supabase is refused. */
export function assertLocal(databaseUrl: string, apiUrl: string | undefined) {
  const database = new URL(databaseUrl);
  if (!isLocal(database.hostname) || database.port !== "54322" || database.search) {
    throw new Error("Refusing to run: the test database must be 127.0.0.1:54322");
  }
  if (!apiUrl || !isLocal(new URL(apiUrl).hostname)) {
    throw new Error("Refusing to run: NEXT_PUBLIC_SUPABASE_URL in .env.local must be the local Supabase");
  }
}

let pool: Pool | undefined;
export function pg(): Pool {
  if (!pool) {
    loadEnv();
    const url = process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
    assertLocal(url, process.env.NEXT_PUBLIC_SUPABASE_URL);
    pool = new Pool({ connectionString: url, max: 5, allowExitOnIdle: true });
  }
  return pool;
}

export async function sql<T = Record<string, unknown>>(text: string, values: unknown[] = []): Promise<T[]> {
  return (await pg().query(text, values)).rows as T[];
}

/** Empties the tournament and puts teams and the schedule back. Accounts stay, as viewers. */
export async function resetDb() {
  const seed = ["20261227000003_teams_and_matches", "20261228000009_knockouts_and_colours", "20261229000019_knockout_lengths", "20261230000021_new_fixture"]
    .map((f) => readFileSync(path.resolve(`supabase/migrations/${f}.sql`), "utf8")).join("\n");
  await pg().query(`
    begin;
    truncate public.awards, public.gallery_photos, public.players, public.matches, public.lineups, public.match_events, public.gambles,
      public.gamble_attempts, public.tiebreak_tosses, public.audit_log, public.processed_requests,
      public.site_visitors, public.page_counts, public.mail_links restart identity;
    update public.profiles set role = 'viewer', team_id = null where role <> 'viewer';
    update public.profiles set last_seen_at = null where last_seen_at is not null;
    update public.teams set colour = null, poster_hidden = false;
    ${seed}
    commit;`);
  // Browser tests upload real photos. pg() above has already refused anything but the local database.
  for (const bucket of ["photos", "gallery", "backups"]) {
    const files = await sql<{ name: string }>("select name from storage.objects where bucket_id = $1", [bucket]);
    if (files.length === 0) continue;
    const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
    const { error } = await client.storage.from(bucket).remove(files.map((f) => f.name));
    if (error) throw error;
  }
}

/** Where /files/... leads, as next.config.ts has it: these tests run without the site. */
export const fileUrl = (path: string | null) => String(path).replace(/^\/files\//, `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/`);
