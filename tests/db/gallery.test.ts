import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET } from "@/app/(public)/gallery/latest/route";
import { db } from "@/lib/server/db";
import { addPicture, deletePicture, editCaption, galleryPreview, publicGallery, type NewPicture } from "@/lib/server/gallery";
import type { AppUser } from "@/lib/server/roles";
import { resetDb, sql } from "../helpers/db";
import { anonClient, createUser, signIn } from "../helpers/factories";
import { jpeg } from "../helpers/pictures";

let admin: AppUser, captain: AppUser, viewer: AppUser;
beforeEach(async () => {
  await resetDb();
  [admin, captain, viewer] = await Promise.all([createUser("admin"), createUser("captain", 4), createUser("viewer")]);
});
afterEach(() => vi.restoreAllMocks());

const picture = (change: Partial<NewPicture> = {}): NewPicture =>
  ({ id: randomUUID(), caption: "", width: 1600, height: 1200, small: jpeg(), large: jpeg(900), ...change });
const add = (change: Partial<NewPicture> = {}, user: AppUser | null = admin) => addPicture(user, picture(change));
const files = async () => (await sql<{ name: string }>("select name from storage.objects where bucket_id = 'gallery' order by name")).map((f) => f.name);
const rows = async () => (await sql<{ n: number }>("select count(*)::int n from public.gallery_photos"))[0]!.n;
const version = async () => Number((await sql<{ version: string }>("select version from public.live_version"))[0]!.version);

it("adds, captions and deletes a picture, logs each change, and tells open pages", async () => {
  const start = await version();
  const added = await add({ caption: "  Kickoff  " });
  if (!added.ok) throw new Error(added.error);
  expect(added.data).toMatchObject({ caption: "Kickoff", width: 1600, height: 1200 });
  const [small, large] = await Promise.all([added.data.smallUrl, added.data.largeUrl].map((u) => fetch(u)));
  expect([small!.status, small!.headers.get("content-type"), (await small!.arrayBuffer()).byteLength]).toEqual([200, "image/jpeg", 100]);
  expect((await large!.arrayBuffer()).byteLength).toBe(900);
  expect(await version()).toBe(start + 1);

  const { id } = added.data;
  expect(await editCaption(admin, { id, caption: "First kickoff" })).toMatchObject({ ok: true, data: { caption: "First kickoff" } });
  expect(await editCaption(admin, { id, caption: "x".repeat(121) })).toMatchObject({ code: "invalid_input" });
  expect((await publicGallery()).photos).toMatchObject([{ id, caption: "First kickoff" }]);
  expect(await deletePicture(admin, { id })).toEqual({ ok: true, data: undefined });
  expect((await publicGallery()).photos).toEqual([]);
  expect(await files()).toEqual([]);
  expect(await version()).toBe(start + 3);
  expect(await deletePicture(admin, { id })).toMatchObject({ code: "picture_not_found" });
  expect(await editCaption(admin, { id, caption: "x" })).toMatchObject({ code: "picture_not_found" });

  const log = await sql("select actor, action, target from public.audit_log order by id");
  expect(log).toEqual(["add_picture", "edit_caption", "delete_picture"].map((action) => ({ actor: admin.id, action, target: `picture:${id}` })));
});

it("only lets admins change the gallery, even with a forged role", async () => {
  const mine = await add();
  if (!mine.ok) throw new Error(mine.error);
  const { id } = mine.data;
  for (const [user, code] of [[null, "not_signed_in"], [viewer, "not_allowed"], [captain, "not_allowed"], [{ ...viewer, role: "admin" }, "not_allowed"]] as const) {
    expect(await add({}, user)).toMatchObject({ code });
    expect(await editCaption(user, { id, caption: "x" })).toMatchObject({ code });
    expect(await deletePicture(user, { id })).toMatchObject({ code });
  }
  expect(await rows()).toBe(1);
  expect(await files()).toHaveLength(2); // the forged attempt left none behind
  for (const client of [anonClient(), await signIn(admin.email)]) {
    expect((await client.storage.from("gallery").upload("x.jpg", jpeg(), { contentType: "image/jpeg" })).error).toBeTruthy();
    expect((await client.storage.from("gallery").list()).data ?? []).toEqual([]);
  }
});

it("refuses wrong file types and heavy files, whatever they claim to be", async () => {
  const fake = new Blob(["<svg onload=alert(1)>"], { type: "image/jpeg" });
  expect(await add({ small: fake })).toMatchObject({ code: "photo_type" });
  expect(await add({ large: fake })).toMatchObject({ code: "photo_type" });
  expect(await add({ large: "text" as unknown as Blob })).toMatchObject({ code: "photo_type" });
  expect(await add({ small: jpeg(200 * 1024) })).toMatchObject({ code: "photo_size" });
  expect(await add({ large: jpeg(900 * 1024) })).toMatchObject({ code: "photo_size" });
  expect(await add({ width: 0 })).toMatchObject({ code: "invalid_input" });
  expect(await add({ id: "../../x" })).toMatchObject({ code: "invalid_input" });
  expect(await rows()).toBe(0);
  expect(await files()).toEqual([]);
});

it.each(["small", "large"])("leaves nothing behind when the %s copy fails to upload, and can be tried again", async (size) => {
  const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
  const storage = db().storage;
  const from = storage.from.bind(storage);
  const spy = vi.spyOn(storage, "from").mockImplementation((bucket) => {
    const real = from(bucket);
    const upload = real.upload.bind(real);
    real.upload = ((path: string, ...rest: [never, never]) => {
      if (path.includes(`/${size}-`)) throw new Error("connection lost");
      return upload(path, ...rest);
    }) as typeof real.upload;
    return real;
  });
  const p = picture();
  expect(await addPicture(admin, p)).toMatchObject({ code: "server_error" });
  expect(quiet).toHaveBeenCalled();
  expect(await rows()).toBe(0);
  expect(await files()).toEqual([]);
  spy.mockRestore();
  expect(await addPicture(admin, p)).toMatchObject({ ok: true });
});

it("adds a picture once when it is sent twice", async () => {
  const p = picture();
  const [a, b] = [await addPicture(admin, p), await addPicture(admin, p)];
  expect(b).toEqual(a);
  expect(await rows()).toBe(1);
  expect(await files()).toHaveLength(2);
});

it("starts with posters, trophies and medals, and never mentions a hidden poster", async () => {
  const first = await publicGallery();
  expect(first.photos).toEqual([]);
  expect(first.starters).toHaveLength(10);
  for (const p of first.starters) expect(p.caption).not.toBe("");
  await sql("update public.teams set poster_hidden = true where id = 5");
  const body = await (await GET()).text();
  expect(JSON.parse(body).starters).toHaveLength(9);
  expect(body.toLowerCase()).not.toContain("gooners");
  expect(JSON.stringify(await galleryPreview(20)).toLowerCase()).not.toContain("gooners");
  // Nothing private either: who added a picture stays with admins.
  await add({ caption: "Toss" });
  const latest = await (await GET()).text();
  expect(latest).toContain("Toss");
  expect(latest).not.toContain(admin.id);
});

it("gives the home page the newest pictures first, then the starters", async () => {
  for (const caption of ["one", "two"]) await add({ caption });
  expect((await galleryPreview(4)).map((p) => p.caption)).toEqual(["two", "one", "Gooners FC", "Trophies are here"]);
  expect(await galleryPreview(1)).toHaveLength(1);
});
