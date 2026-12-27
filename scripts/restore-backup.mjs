// Replaces ALL matches, squads, events and gambles with a backup file. Accounts are not touched.
// Usage: node --env-file=.env.local scripts/restore-backup.mjs backup.json --replace-everything-on=<host>
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const [file, flag] = process.argv.slice(2);
const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SECRET_KEY: key } = process.env;
if (!file || !url || !key) {
  console.error("Usage: node --env-file=.env.local scripts/restore-backup.mjs backup.json --replace-everything-on=<host>");
  process.exit(1);
}
const backup = JSON.parse(readFileSync(file, "utf8"));
const host = new URL(url).host;
const count = (t) => backup[t]?.length ?? 0;
console.log(`Backup from ${backup.madeAt}: ${count("players")} players, ${count("match_events")} events, ${count("gambles")} gambles.`);
if (flag !== `--replace-everything-on=${host}`) {
  console.error(`Nothing changed. To replace everything on ${host}, add: --replace-everything-on=${host}`);
  process.exit(1);
}
const { error } = await createClient(url, key, { auth: { persistSession: false } }).rpc("restore_backup", { p_backup: backup });
if (error) {
  console.error(`Nothing changed: ${error.message}`);
  process.exit(1);
}
console.log("Restored.");
