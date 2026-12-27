// Replaces ALL matches, squads, events and gambles with a backup file. Accounts are not touched.
// Usage: node --env-file=.env.local scripts/restore-backup.mjs backup.json --replace-everything-on=<host>
// Add --clean-matches for a clean start after practice: keeps squads and team colours from the backup and
// clears every match, event, line-up, gamble and coin toss.
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
const clean = args.includes("--clean-matches");
const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SECRET_KEY: key } = process.env;
if (!file || !url || !key) {
  console.error("Usage: node --env-file=.env.local scripts/restore-backup.mjs backup.json --replace-everything-on=<host>");
  process.exit(1);
}
const backup = JSON.parse(readFileSync(file, "utf8"));
const host = new URL(url).host;
const count = (t) => backup[t]?.length ?? 0;
console.log(`Backup from ${backup.madeAt}: ${count("players")} players, ${count("match_events")} events, ${count("gambles")} gambles.`);
if (clean) {
  for (const t of ["lineups", "match_events", "gambles", "tiebreak_tosses"]) backup[t] = [];
  backup.matches = backup.matches.map((m) => ({
    ...m,
    ...(m.stage === "group" ? {} : { home_team_id: null, away_team_id: null }),
    status: "scheduled", delay_min: 0, h1_stoppage_s: 0, h2_stoppage_s: 0, version: 0, walkover_winner_id: null,
    h1_started_at: null, h1_ended_at: null, h2_started_at: null, h2_ended_at: null, finished_at: null,
  }));
  console.log("Clean start: squads are kept, all matches go back to not started, and every gamble is removed.");
}
if (!args.includes(`--replace-everything-on=${host}`)) {
  console.error(`Nothing changed. To replace everything on ${host}, add: --replace-everything-on=${host}`);
  process.exit(1);
}
const { error } = await createClient(url, key, { auth: { persistSession: false } }).rpc("restore_backup", { p_backup: backup });
if (error) {
  console.error(`Nothing changed: ${error.message}`);
  process.exit(1);
}
console.log("Restored.");
