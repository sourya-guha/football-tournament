import { beforeEach, expect, it } from "vitest";
import { loadTournament } from "@/lib/server/data";
import { undoMatch } from "@/lib/server/matches";
import { removePlayer, removePlayerPhoto, savePlayer, uploadPlayerPhoto } from "@/lib/server/players";
import type { AppUser } from "@/lib/server/roles";
import { resetDb, sql } from "../helpers/db";
import { createLineups, createSquads, createUser, getMatch, playMatch, type Squads } from "../helpers/factories";

let organizer: AppUser, captain: AppUser, squads: Squads;
beforeEach(async () => {
  await resetDb();
  organizer = await createUser("organizer");
  captain = await createUser("captain", 4);
  squads = await createSquads([4, 5]);
});
const newPlayer = { teamId: 4, name: "  Asha Roy ", jerseyNo: 77, position: "MID", batchYear: 2022 } as const;
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

it("captains edit their own squad only", async () => {
  const added = await savePlayer(captain, newPlayer);
  expect(added).toMatchObject({ ok: true, data: { name: "Asha Roy", jerseyNo: 77, photoUrl: null } });
  const id = added.ok ? added.data.id : "";
  expect(await savePlayer(captain, { ...newPlayer, id, jerseyNo: 1 })).toMatchObject({ code: "jersey_taken" });
  expect(await savePlayer(captain, { ...newPlayer, id, name: "Asha R" })).toMatchObject({ ok: true, data: { id, name: "Asha R" } });
  expect(await savePlayer(captain, { ...newPlayer, teamId: 5 })).toMatchObject({ code: "not_allowed" });
  expect(await savePlayer(captain, { ...newPlayer, id: squads[5].playerIds[0] })).toMatchObject({ code: "player_not_found" });
  expect(await removePlayer(captain, { playerId: squads[5].playerIds[0] })).toMatchObject({ code: "not_allowed" });
  expect(await savePlayer(captain, { ...newPlayer, name: " " })).toMatchObject({ code: "invalid_input" });
});

it("removing hides a player, frees the number and leaves coming line-ups", async () => {
  await createLineups(1);
  const [playerId] = squads[4].playerIds;
  expect(await removePlayer(captain, { playerId })).toMatchObject({ ok: true });
  const data = await loadTournament();
  expect(data.players.some((p) => p.id === playerId)).toBe(false);
  expect(data.removedPlayers.map((p) => p.id)).toEqual([playerId]);
  expect(data.lineups.some((l) => l.playerId === playerId)).toBe(false);
  expect(await savePlayer(captain, { ...newPlayer, jerseyNo: 1 })).toMatchObject({ ok: true });
});

it("squads lock for captains at the first kickoff, not for organizers", async () => {
  await playMatch(1, "first_half", organizer);
  const [playerId] = squads[4].playerIds;
  expect(await savePlayer(captain, newPlayer)).toMatchObject({ code: "squad_locked" });
  expect(await removePlayer(captain, { playerId })).toMatchObject({ code: "squad_locked" });
  expect(await uploadPlayerPhoto(captain, { playerId, file: new Blob([PNG]) })).toMatchObject({ code: "squad_locked" });
  expect(await sql("select 1 from storage.objects where name like '4/%'")).toEqual([]); // nothing left behind
  expect(await savePlayer(organizer, newPlayer)).toMatchObject({ ok: true });
  await undoMatch(organizer, { matchId: 1, expectedVersion: (await getMatch(1)).version });
  expect(await savePlayer(captain, { ...newPlayer, jerseyNo: 78 })).toMatchObject({ ok: true });
});

it("stores real images only, under a random name, and replaces the old file", async () => {
  const [playerId] = squads[4].playerIds;
  const upload = (parts: BlobPart[], type = "image/png") => uploadPlayerPhoto(captain, { playerId, file: new Blob(parts, { type }) });
  expect(await upload(["<svg onload=alert(1)>"])).toMatchObject({ code: "photo_type" });
  expect(await upload([PNG, new Uint8Array(2 * 1024 * 1024)])).toMatchObject({ code: "photo_size" });
  expect(await uploadPlayerPhoto(captain, { playerId: squads[5].playerIds[0], file: new Blob([PNG]) })).toMatchObject({ code: "not_allowed" });

  const first = await upload([PNG], "text/html");
  if (!first.ok) throw new Error(first.error);
  expect(first.data.photoUrl).toMatch(/\/photos\/4\/[0-9a-f-]{36}\.png$/);
  const response = await fetch(first.data.photoUrl!);
  expect([response.status, response.headers.get("content-type")]).toEqual([200, "image/png"]);

  const next = await upload([PNG]);
  expect(next.ok && next.data.photoUrl).not.toBe(first.data.photoUrl);
  expect(await sql("select 1 from storage.objects where name like '4/%'")).toHaveLength(1);
  expect(await removePlayerPhoto(captain, { playerId })).toMatchObject({ ok: true, data: { photoUrl: null } });
  expect(await sql("select 1 from storage.objects where name like '4/%'")).toEqual([]);
});
