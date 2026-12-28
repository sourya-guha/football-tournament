import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { PublicGallery } from "@/components/gallery/types";
import type { GalleryPhoto } from "@/lib/types";
import { db, rpc } from "./db";
import { AppError, attempt, type ServerResult } from "./errors";
import { imageType } from "./image-type";
import { uuid } from "./inputs";
import { assertRole, type AppUser } from "./roles";

type User = AppUser | null;

interface PhotoRow { id: string; small_path: string; large_path: string; width: number; height: number; caption: string }

const bucket = () => db().storage.from("gallery");
const urlOf = (path: string) => bucket().getPublicUrl(path).data.publicUrl;
const toPhoto = (r: PhotoRow): GalleryPhoto => ({
  id: r.id, smallUrl: urlOf(r.small_path), largeUrl: urlOf(r.large_path), width: r.width, height: r.height, caption: r.caption,
});

/** Supplied with the site, so nobody uploads or deletes them. `teamId` marks a poster, which an admin can hide. */
const STARTERS: { file: string; folder: "posters" | "trophies"; width: number; height: number; caption: string; teamId?: number }[] = [
  { file: "gooners", folder: "posters", width: 768, height: 1280, caption: "Gooners FC", teamId: 5 },
  { file: "trophies", folder: "trophies", width: 1000, height: 562, caption: "Trophies are here" },
  { file: "revengers", folder: "posters", width: 896, height: 1119, caption: "Revengers FC", teamId: 3 },
  { file: "khela-hobe", folder: "posters", width: 893, height: 1600, caption: "Khela Hobe Syndicate", teamId: 2 },
  { file: "winner", folder: "trophies", width: 640, height: 1000, caption: "The cup" },
  { file: "inter-mommy", folder: "posters", width: 900, height: 1350, caption: "Inter Mommy", teamId: 4 },
  { file: "medals", folder: "trophies", width: 700, height: 1244, caption: "Gold and silver medals" },
  { file: "comeback-11", folder: "posters", width: 900, height: 900, caption: "Comeback 11", teamId: 6 },
  { file: "np-oh-yeah", folder: "posters", width: 900, height: 963, caption: "NP Oh Yeah FC", teamId: 1 },
  { file: "mvp", folder: "trophies", width: 640, height: 883, caption: "Gold ball" },
];

/** Small copies of the starters are in public/gallery. */
async function starters(): Promise<GalleryPhoto[]> {
  const { data, error } = await db().from("teams").select("id").eq("poster_hidden", true);
  if (error) throw new Error(`Could not load hidden posters: ${error.message}`);
  const hidden = new Set(data.map((t) => t.id as number));
  return STARTERS.filter((s) => s.teamId === undefined || !hidden.has(s.teamId)).map((s) => ({
    id: s.file, smallUrl: `/gallery/${s.file}.webp`, largeUrl: `/${s.folder}/${s.file}.webp`, width: s.width, height: s.height, caption: s.caption,
  }));
}

/** Newest first. The API returns at most 1000, far more than one day's pictures. */
async function uploaded(limit = 1000): Promise<GalleryPhoto[]> {
  const { data, error } = await db().from("gallery_photos").select("id, small_path, large_path, width, height, caption")
    .is("removed_at", null).order("position").order("added_at", { ascending: false }).order("id").limit(limit);
  if (error) throw new Error(`Could not load the gallery: ${error.message}`);
  return data.map(toPhoto);
}

/** Everything the Gallery page shows. A hidden poster is not in here at all. */
export async function publicGallery(): Promise<PublicGallery> {
  const madeAt = new Date().toISOString();
  const [photos, fixed] = await Promise.all([uploaded(), starters()]);
  return { madeAt, photos, starters: fixed };
}

/** The first few gallery pictures, for the strip on the home page. Use `smallUrl` there. */
export async function galleryPreview(limit = 6): Promise<GalleryPhoto[]> {
  const [photos, fixed] = await Promise.all([uploaded(limit), starters()]);
  return [...photos, ...fixed].slice(0, limit);
}

async function deleteFiles(paths: string[]) {
  const { error } = await bucket().remove(paths).catch((e: unknown) => ({ error: e as Error }));
  if (error) console.error(`Could not delete gallery files: ${error.message}`); // harmless leftover: nothing lists them
}

/** The browser aims for about 40 KB and 250 KB. These leave room for detailed pictures. */
const MAX_BYTES = { small: 150 * 1024, large: 800 * 1024 };

const caption = z.string().trim().max(120);
const photoInput = z.object({ id: uuid });
const captionInput = z.object({ id: uuid, caption });
const side = z.coerce.number().int().min(1).max(10000);
const addInput = z.object({ id: uuid, caption, width: side, height: side });

export type NewPicture = z.input<typeof addInput> & { small: Blob; large: Blob };

/** Both files are stored before the picture is listed, so a failed upload can never leave a broken one. */
export const addPicture = (user: User, input: NewPicture): Promise<ServerResult<GalleryPhoto>> =>
  attempt(async () => {
    assertRole(user, "admin");
    const i = addInput.parse(input);
    const files = await Promise.all((["small", "large"] as const).map(async (size) => {
      const file = input[size];
      if (!(file instanceof Blob)) throw new AppError("photo_type");
      if (file.size > MAX_BYTES[size]) throw new AppError("photo_size");
      const bytes = new Uint8Array(await file.arrayBuffer());
      const type = imageType(bytes);
      if (!type) throw new AppError("photo_type");
      return { bytes, type, path: `${i.id}/${size}-${randomUUID()}.${type.ext}` };
    }));
    const paths = files.map((f) => f.path) as [string, string];
    const done = await Promise.allSettled(
      files.map((f) => bucket().upload(f.path, f.bytes, { contentType: f.type.mime, cacheControl: "31536000" })));
    const failed = done.map((d) => (d.status === "rejected" ? String(d.reason) : d.value.error?.message)).find(Boolean);
    if (failed) {
      await deleteFiles(paths);
      throw new Error(`Could not store a picture: ${failed}`);
    }
    let row: PhotoRow;
    try {
      row = await rpc<PhotoRow>("add_gallery_photo", {
        p_id: i.id, p_small_path: paths[0], p_large_path: paths[1], p_width: i.width, p_height: i.height, p_caption: i.caption, p_actor: user.id,
      });
    } catch (e) {
      // Only when the database said no. If its answer got lost, the picture may be listed and needs its files.
      if (e instanceof AppError) await deleteFiles(paths);
      throw e;
    }
    // Sent twice, because the first answer got lost: the first copy is already in the gallery.
    if (row.small_path !== paths[0]) await deleteFiles(paths);
    return toPhoto(row);
  });

export const editCaption = (user: User, input: z.input<typeof captionInput>): Promise<ServerResult<GalleryPhoto>> =>
  attempt(async () => {
    assertRole(user, "admin");
    const i = captionInput.parse(input);
    return toPhoto(await rpc("set_gallery_caption", { p_photo: i.id, p_caption: i.caption, p_actor: user.id }));
  });

export const deletePicture = (user: User, input: z.input<typeof photoInput>): Promise<ServerResult> =>
  attempt(async () => {
    assertRole(user, "admin");
    const row = await rpc<PhotoRow>("remove_gallery_photo", { p_photo: photoInput.parse(input).id, p_actor: user.id });
    await deleteFiles([row.small_path, row.large_path]);
    return undefined;
  });
