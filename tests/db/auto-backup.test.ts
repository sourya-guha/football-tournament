import { beforeEach, expect, it, vi } from "vitest";
import { loadTournament } from "@/lib/server/data";
import { backUpIfDue, listBackups, readBackup } from "@/lib/server/backups";
import { db } from "@/lib/server/db";
import { undoMatch } from "@/lib/server/matches";
import type { AppUser } from "@/lib/server/roles";
import { siteHealth } from "@/lib/server/visits";
import { resetDb, sql } from "../helpers/db";
import { anonClient, createSquads, createUser, getMatch, playMatch, signIn } from "../helpers/factories";

let admin: AppUser;
const names = async () => {
  const list = await listBackups(admin);
  if (!list.ok) throw new Error(list.error);
  return list.data.map((b) => b.name);
};

beforeEach(async () => {
  await resetDb();
  admin = await createUser("admin");
  await createSquads([4, 5, 6]);
});

it("saves one full copy after each match, which restores everything", async () => {
  await backUpIfDue();
  expect(await names()).toEqual([]);
  await playMatch(1, "second_half", admin, { home: 2 });
  await backUpIfDue();
  expect(await names()).toEqual([]);

  await sql("select public.end_second_half(1::smallint, (select version from public.matches where id = 1), $1)", [admin.id]);
  await backUpIfDue();
  await backUpIfDue(); // nothing new
  const [name, ...more] = await names();
  expect(name).toMatch(/^after-match-01-/);
  expect(more).toEqual([]);
  const data = await loadTournament();
  expect(await siteHealth(admin, data)).toMatchObject({ data: { finishedSinceBackup: 0 } });

  const saved = await readBackup(admin, name!);
  if (!saved.ok) throw new Error(saved.error);
  await sql("delete from public.match_events");
  await sql("select public.restore_backup($1)", [saved.data]);
  expect((await loadTournament()).events).toEqual(data.events);
});

it("saves again when full time was undone and called again", async () => {
  await playMatch(1, "finished", admin);
  await backUpIfDue();
  await undoMatch(admin, { matchId: 1, expectedVersion: (await getMatch(1)).version });
  await backUpIfDue();
  expect(await names()).toHaveLength(1);
  await new Promise((r) => setTimeout(r, 1100)); // names go by the second
  await sql("select public.end_second_half(1::smallint, (select version from public.matches where id = 1), $1)", [admin.id]);
  await backUpIfDue();
  expect(await names()).toHaveLength(2);
});

it("never throws, and catches up after a failure", async () => {
  const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
  await playMatch(1, "finished", admin);
  const broken = vi.spyOn(db().storage, "from").mockImplementation(() => { throw new Error("storage is down"); });
  await expect(backUpIfDue()).resolves.toBeUndefined();
  expect(quiet).toHaveBeenCalledWith(expect.stringContaining("storage is down"));
  broken.mockRestore();
  quiet.mockRestore();
  expect(await names()).toEqual([]);
  await backUpIfDue();
  expect(await names()).toHaveLength(1);
});

it("is for admins only", async () => {
  await playMatch(1, "finished", admin);
  await backUpIfDue();
  const [name] = await names();
  const viewer = await createUser("viewer");
  for (const user of [null, viewer]) {
    expect((await listBackups(user)).ok).toBe(false);
    expect((await readBackup(user, name!)).ok).toBe(false);
  }
  for (const client of [anonClient(), await signIn(viewer.email)]) {
    expect((await client.storage.from("backups").list()).data ?? []).toEqual([]);
    expect((await client.storage.from("backups").download(name!)).error).toBeTruthy();
  }
  expect((await fetch(db().storage.from("backups").getPublicUrl(name!).data.publicUrl)).ok).toBe(false);
  for (const bad of ["../photos/x.json", "after-match-01.txt"]) expect(await readBackup(admin, bad)).toMatchObject({ code: "invalid_input" });
  expect(await readBackup(admin, "after-match-99-2027.json")).toMatchObject({ code: "backup_not_found" });
});
