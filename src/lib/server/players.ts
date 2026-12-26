import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Player } from "@/lib/types";
import { toPlayer } from "./data";
import { db, rpc } from "./db";
import { AppError, attempt, type ServerResult } from "./errors";
import { teamId, uuid } from "./inputs";
import { assertRole, type AppUser } from "./roles";

type User = AppUser | null;
interface PlayerRow { id: string; team_id: number; photo_path: string | null }

const playerInput = z.object({
  /** Leave out to add a player. */
  id: uuid.optional(),
  teamId,
  name: z.string().trim().min(1).max(60),
  jerseyNo: z.int().min(0).max(99),
  position: z.enum(["GK", "DEF", "MID", "FWD"]),
  batchYear: z.int().min(1950).max(2030).nullable().default(null),
});
const idInput = z.object({ playerId: uuid });

/** Captains: own team only, until the first kickoff of the day. Organizers: any time. */
export const savePlayer = (user: User, input: z.input<typeof playerInput>): Promise<ServerResult<Player>> =>
  attempt(async () => {
    assertRole(user, "captain", "organizer");
    const i = playerInput.parse(input);
    return toPlayer(await rpc("save_player", {
      p_player: i.id ?? null, p_team: i.teamId, p_name: i.name, p_jersey_no: i.jerseyNo,
      p_position: i.position, p_batch_year: i.batchYear, p_actor: user.id,
    }));
  });

/** Hides the player from the squad but keeps their goals and cards. */
export const removePlayer = (user: User, input: z.input<typeof idInput>): Promise<ServerResult> =>
  attempt(async () => {
    assertRole(user, "captain", "organizer");
    await rpc("remove_player", { p_player: idInput.parse(input).playerId, p_actor: user.id });
    return undefined;
  });

const MAX_BYTES = 2 * 1024 * 1024;

/** Reads the first bytes, because a file name or declared type can lie. */
function imageType(b: Uint8Array): { ext: string; mime: string } | null {
  const starts = (offset: number, ...bytes: number[]) => bytes.every((x, i) => b[offset + i] === x);
  if (starts(0, 0xff, 0xd8, 0xff)) return { ext: "jpg", mime: "image/jpeg" };
  if (starts(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return { ext: "png", mime: "image/png" };
  if (starts(0, 0x52, 0x49, 0x46, 0x46) && starts(8, 0x57, 0x45, 0x42, 0x50)) return { ext: "webp", mime: "image/webp" };
  return null;
}

async function findPlayer(user: AppUser, id: string): Promise<PlayerRow> {
  const { data, error } = await db().from("players").select("id, team_id, photo_path").eq("id", id).is("removed_at", null).maybeSingle();
  if (error) throw new Error(`Could not load player: ${error.message}`);
  if (!data) throw new AppError("player_not_found");
  if (user.role === "captain" && data.team_id !== user.teamId) throw new AppError("not_allowed");
  return data;
}

async function deleteFile(path: string | null) {
  if (!path) return;
  const { error } = await db().storage.from("photos").remove([path]);
  if (error) console.error(`Could not delete an old photo: ${error.message}`); // harmless leftover
}

export const uploadPlayerPhoto = (user: User, input: { playerId: string; file: Blob }): Promise<ServerResult<Player>> =>
  attempt(async () => {
    assertRole(user, "captain", "organizer");
    const { playerId } = idInput.parse(input);
    if (!(input.file instanceof Blob)) throw new AppError("photo_type");
    if (input.file.size > MAX_BYTES) throw new AppError("photo_size");
    const bytes = new Uint8Array(await input.file.arrayBuffer());
    const type = imageType(bytes);
    if (!type) throw new AppError("photo_type");
    const before = await findPlayer(user, playerId);
    const path = `${before.team_id}/${randomUUID()}.${type.ext}`;
    const { error } = await db().storage.from("photos").upload(path, bytes, { contentType: type.mime, cacheControl: "31536000" });
    if (error) throw new Error(`Could not store photo: ${error.message}`);
    let row: PlayerRow;
    try {
      row = await rpc<PlayerRow>("set_player_photo", { p_player: playerId, p_photo_path: path, p_actor: user.id });
    } catch (e) {
      await deleteFile(path);
      throw e;
    }
    await deleteFile(before.photo_path);
    return toPlayer(row);
  });

export const removePlayerPhoto = (user: User, input: z.input<typeof idInput>): Promise<ServerResult<Player>> =>
  attempt(async () => {
    assertRole(user, "captain", "organizer");
    const { playerId } = idInput.parse(input);
    const before = await findPlayer(user, playerId);
    const row = await rpc("set_player_photo", { p_player: playerId, p_photo_path: null, p_actor: user.id });
    await deleteFile(before.photo_path);
    return toPlayer(row);
  });
