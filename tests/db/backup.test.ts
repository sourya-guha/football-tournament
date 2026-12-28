import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { beforeEach, expect, it } from "vitest";
import { db } from "@/lib/server/db";
import { addPicture, deletePicture, publicGallery } from "@/lib/server/gallery";
import { makeBackup } from "@/lib/server/knockouts";
import { uploadPlayerPhoto } from "@/lib/server/players";
import type { AppUser } from "@/lib/server/roles";
import { resetDb, sql } from "../helpers/db";
import { createSquads, createUser, playMatch, type Squads } from "../helpers/factories";
import { jpeg } from "../helpers/pictures";

let admin: AppUser, squads: Squads;
type Backup = Record<string, unknown> & { teams: Record<string, unknown>[]; awards: Record<string, unknown>[] };

const award = (kind: string, match: number | null, team: number | null, player: string | null, announce: boolean) =>
  sql("select public.save_award($1, $2, $3, $4, 'note', $5, null, $6)", [kind, match, team, player, announce, admin.id]);
const picture = async (caption: string) => {
  const added = await addPicture(admin, { id: randomUUID(), caption, width: 1600, height: 1200, small: jpeg(), large: jpeg(900) });
  if (!added.ok) throw new Error(added.error);
  return added.data;
};
const backUp = async () => {
  const made = await makeBackup(admin);
  if (!made.ok) throw new Error(made.error);
  return JSON.parse(JSON.stringify(made.data)) as Backup;
};
const restore = async (backup: unknown) =>
  (await sql<{ report: Record<string, unknown> }>("select public.restore_backup($1) report", [JSON.stringify(backup)]))[0]!.report;
/** Every row a backup covers, as the database has it. */
const everything = async () => {
  const all: Record<string, unknown> = {};
  for (const table of ["teams", "players", "matches", "lineups", "match_events", "gambles", "awards", "gallery_photos"]) {
    all[table] = (await sql(`select to_jsonb(t) r from public.${table} t order by to_jsonb(t)::text`)).map((r) => r.r);
  }
  return all;
};
const damage = async () => {
  for (const table of ["awards", "gallery_photos", "match_events", "lineups", "players"]) await sql(`delete from public.${table}`);
  await sql("update public.teams set poster_hidden = false, colour = '#000000'");
};

beforeEach(async () => {
  await resetDb();
  admin = await createUser("admin");
  squads = await createSquads();
  await playMatch(1, "finished", admin, { home: 2, away: 1 });
  await award("winner", null, 4, null, true);
  await award("mvp", null, null, squads[4].playerIds[2], false); // private
  await award("motm", 1, null, squads[5].playerIds[1], true);
  await sql("update public.teams set poster_hidden = true where id = 3");
});

it("brings back awards, private ones too, the gallery, hidden posters and colours", async () => {
  await picture("Kickoff");
  const removed = await picture("Blurred");
  await deletePicture(admin, { id: removed.id });
  const before = await everything();
  const backup = await backUp();
  expect(backup.format).toBe("bbc-backup-2");
  expect(backup.about).toContain("picture files themselves are not in this backup");
  expect(backup.awards).toHaveLength(3);

  // Restoring over awards used to fail, because they point at players and matches.
  expect(await restore(backup)).toMatchObject({ awards: 3, pictures: 1, missing_pictures: [], unlisted_pictures: 0 });
  expect(await everything()).toEqual(before);
  await damage();
  expect(await everything()).not.toEqual(before);
  await restore(backup);
  expect(await everything()).toEqual(before);
});

it("restores a backup made before awards and the gallery were included", async () => {
  const kept = await picture("Kickoff");
  const old = await backUp();
  Object.assign(old, { format: "bbc-backup-1", awards: undefined, gallery_photos: undefined, about: undefined });
  for (const t of old.teams) delete t.poster_hidden;
  // Won by someone the backup has never heard of.
  const late = randomUUID();
  await sql("insert into public.players (id, team_id, name, jersey_no, position) values ($1, 1, 'Late', 55, 'MID')", [late]);
  await award("playmaker", null, null, late, true);
  await sql("update public.teams set colour = '#000000'");

  expect(await restore(old)).toMatchObject({ awards: 3, awards_dropped: 1, pictures: 1 });
  expect((await sql("select kind from public.awards order by kind")).map((a) => a.kind)).toEqual(["motm", "mvp", "winner"]);
  expect((await publicGallery()).photos).toEqual([kept]);
  expect(await sql("select id, colour from public.teams where poster_hidden")).toEqual([{ id: 3, colour: "#FFD21F" }]);

  // Man of the Match goes too when the backup is from before that match finished.
  const matches = (old.matches as Record<string, unknown>[]).map((m) => ({ ...m, status: "scheduled", finished_at: null }));
  expect(await restore({ ...old, matches })).toMatchObject({ awards: 2, awards_dropped: 1 });
});

it("changes nothing when any part of it fails", async () => {
  await picture("Kickoff");
  const backup = await backUp();
  await sql("update public.teams set colour = '#123456' where id = 1");
  const before = await everything();
  const bad = [
    { ...backup, awards: [{ ...backup.awards[0], id: randomUUID(), team_id: null, player_id: randomUUID(), kind: "defender" }] },
    { ...backup, gallery_photos: [{ id: randomUUID(), caption: "no files" }] },
    { ...backup, awards: undefined }, // cut short
    { ...backup, gallery_photos: undefined },
    { ...backup, format: "bbc-backup-3" },
    { ...backup, teams: undefined },
  ];
  for (const b of bad) {
    await expect(restore(b)).rejects.toThrow();
    expect(await everything()).toEqual(before);
  }
});

it("leaves out pictures whose files are gone, and the script says which", async () => {
  await picture("Still here");
  const gone = await picture("Lost picture");
  expect(await uploadPlayerPhoto(admin, { playerId: squads[4].playerIds[0], file: jpeg() })).toMatchObject({ ok: true });
  const backup = await backUp();
  const paths = (await sql<{ large_path: string }>("select large_path from public.gallery_photos where id = $1", [gone.id])).map((r) => r.large_path);
  await db().storage.from("gallery").remove(paths); // one of its two files is enough
  const [{ photo_path }] = await sql<{ photo_path: string }>("select photo_path from public.players where photo_path is not null") as [{ photo_path: string }];
  await db().storage.from("photos").remove([photo_path]);
  await picture("After the backup");

  const dir = mkdtempSync(path.join(tmpdir(), "bbc-"));
  const file = path.join(dir, "backup.json");
  writeFileSync(file, JSON.stringify(backup));
  let said: string;
  try {
    const run = (...flags: string[]) => execFileSync(process.execPath, ["scripts/restore-backup.mjs", file, ...flags], { encoding: "utf8", stdio: "pipe" });
    expect(() => run()).toThrow("Nothing changed");
    expect(await sql("select 1 from public.gallery_photos where removed_at is null")).toHaveLength(3);
    said = execFileSync("node", ["scripts/restore-backup.mjs", file, "--replace-everything-on=127.0.0.1:54321", "2>&1"], { encoding: "utf8", shell: true });
  } finally {
    rmSync(dir, { recursive: true });
  }
  expect(said).toContain("Picture files are not in a backup, only the list of them.");
  expect(said).toContain("3 awards and 1 gallery picture.");
  expect(said).toContain("Added after this backup, so no longer in the gallery: 1 picture.");
  expect(said).toMatch(/WARNING: 1 gallery picture left out[^\n]*\n {2}- Lost picture/);
  expect(said).toMatch(/WARNING: 1 player photo left out[^\n]*\n {2}- Player 4-1/);
  expect((await publicGallery()).photos.map((p) => p.caption)).toEqual(["Still here"]);
  expect(await sql("select 1 from public.players where photo_path is not null")).toEqual([]);
});
