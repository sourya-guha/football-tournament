// Replaces ALL matches, squads, events, gambles, awards and the gallery list with a backup file. Accounts are not touched.
// A backup holds the list of pictures, not the picture files. Any that no longer exist are left off the site and named here.
// Usage: node --env-file=.env.local scripts/restore-backup.mjs backup.json --replace-everything-on=<host>
// Add --clean-matches for a clean start after practice: keeps squads, team colours and the gallery from the
// backup and clears every match, event, line-up, gamble, coin toss and award.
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
console.log(`Backup from ${backup.madeAt}: ${count("players")} players, ${count("match_events")} events, ${count("gambles")} gambles, ${count("awards")} awards, ${(backup.gallery_photos ?? []).filter((g) => !g.removed_at).length} gallery pictures.`);
console.log("Picture files are not in a backup, only the list of them. A picture whose file is gone can't be brought back by this.");
if (!backup.gallery_photos) console.log("This is an older backup without awards or the gallery. The gallery stays as it is now, and so does every award that still fits.");
if (clean) {
  for (const t of ["lineups", "match_events", "gambles", "tiebreak_tosses", "awards"]) backup[t] = [];
  backup.matches = backup.matches.map((m) => ({
    ...m,
    ...(m.stage === "group" ? {} : { home_team_id: null, away_team_id: null }),
    status: "scheduled", delay_min: 0, h1_stoppage_s: 0, h2_stoppage_s: 0, version: 0, walkover_winner_id: null,
    h1_started_at: null, h1_ended_at: null, h2_started_at: null, h2_ended_at: null, finished_at: null,
    golden_started_at: null, golden_ended_at: null,
  }));
  console.log("Clean start: squads are kept, all matches go back to not started, and every gamble and award is removed.");
}
if (!args.includes(`--replace-everything-on=${host}`)) {
  console.error(`Nothing changed. To replace everything on ${host}, add: --replace-everything-on=${host}`);
  process.exit(1);
}
const { data: report, error } = await createClient(url, key, { auth: { persistSession: false } }).rpc("restore_backup", { p_backup: backup });
if (error) {
  console.error(`Nothing changed: ${error.message}`);
  process.exit(1);
}
console.log("Restored.");
// Null if the database still has the function from before awards and the gallery were included.
if (report) {
  const n = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
  console.log(`Now on the site: ${n(report.awards, "award")} and ${n(report.pictures, "gallery picture")}.`);
  if (report.awards_dropped) console.log(`Removed, because the player or finished match isn't in this backup: ${n(report.awards_dropped, "award")}.`);
  if (report.unlisted_pictures) console.log(`Added after this backup, so no longer in the gallery: ${n(report.unlisted_pictures, "picture")}. Add them again if you want them.`);
  const warn = (what, names) => {
    if (names.length) console.warn(`WARNING: ${n(names.length, what)} left out, because the files no longer exist. Add them again:\n${names.map((x) => `  - ${x}`).join("\n")}`);
  };
  warn("gallery picture", report.missing_pictures.map((p) => p.caption || `(no caption) ${p.id}`));
  warn("player photo", report.missing_player_photos);
}
