import AxeBuilder from "@axe-core/playwright";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import type { AppUser } from "@/lib/server/roles";
import { addSession } from "../helpers/browser-session";
import { resetDb, sql } from "../helpers/db";
import { createUser } from "../helpers/factories";

let admin: AppUser;
test.beforeEach(async () => {
  await resetDb();
  admin = await createUser("admin");
});

const shot = async (page: Page, name: string, fullPage = true) => {
  if (!process.env.SHOTS) return;
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(process.env.SHOTS, `${name}-${test.info().project.name}.png`), fullPage });
};
const tiles = (page: Page) => page.getByRole("list", { name: "Pictures" }).getByRole("listitem");
const check = async (page: Page) => {
  await page.waitForTimeout(600);
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).exclude("nextjs-portal").analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
};

/** Says "turn me a quarter to the right" and "taken in Kolkata", as phone photos do. */
function exif(): Buffer {
  const tiff = Buffer.alloc(8 + 30 + 18 + 8);
  tiff.write("MM", 0, "latin1");
  tiff.writeUInt16BE(42, 2);
  tiff.writeUInt32BE(8, 4);
  tiff.writeUInt16BE(2, 8);
  const entry = (at: number, tag: number, type: number, count: number) => { tiff.writeUInt16BE(tag, at); tiff.writeUInt16BE(type, at + 2); tiff.writeUInt32BE(count, at + 4); };
  entry(10, 0x0112, 3, 1);
  tiff.writeUInt16BE(6, 18);
  entry(22, 0x8825, 4, 1);
  tiff.writeUInt32BE(38, 30);
  tiff.writeUInt16BE(1, 38);
  entry(40, 0x001d, 2, 8); // where the camera writes, for example, the date of the position
  tiff.writeUInt32BE(56, 48);
  tiff.write("KOLKATA\0", 56, "latin1");
  const head = Buffer.from([0xff, 0xe1, 0, 0]);
  const body = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), tiff]);
  head.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([head, body]);
}

/** 12 megapixels with noise, so it weighs several MB like a real one. */
async function phonePhoto(page: Page): Promise<Buffer> {
  const base64 = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [4000, 3000];
    const c = canvas.getContext("2d")!;
    const noise = c.createImageData(500, 500);
    for (let i = 0; i < noise.data.length; i++) noise.data[i] = i % 4 === 3 ? 255 : 90 + Math.random() * 110;
    for (let x = 0; x < 4000; x += 500) for (let y = 0; y < 3000; y += 500) c.putImageData(noise, x, y);
    c.fillStyle = "#1657e0";
    c.fillRect(0, 0, 4000, 1000); // sky
    const blob = await new Promise<Blob>((done) => canvas.toBlob((b) => done(b!), "image/jpeg", 0.92));
    return new Promise<string>((done) => {
      const reader = new FileReader();
      reader.onload = () => done(String(reader.result).split(",")[1]!);
      reader.readAsDataURL(blob);
    });
  });
  const plain = Buffer.from(base64, "base64");
  return Buffer.concat([plain.subarray(0, 2), exif(), plain.subarray(2)]);
}

test("an admin adds a phone photo over mobile data, captions it and deletes it, and viewers follow", async ({ browser, context, baseURL }, info) => {
  test.setTimeout(150_000);
  const visitor = await (await browser.newContext({ ...info.project.use, baseURL })).newPage();
  await visitor.goto("/gallery");
  await expect(tiles(visitor)).toHaveCount(10);
  await expect(visitor.getByRole("button", { name: /Choose pictures|Edit/ })).toHaveCount(0);

  await addSession(context, admin, baseURL!);
  const page = await context.newPage();
  await page.goto("/gallery");
  await expect(page.getByRole("button", { name: "Choose pictures" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Take a photo" })).toBeVisible({ visible: info.project.name === "phone" });
  const photo = await phonePhoto(page);
  expect(photo.length).toBeGreaterThan(3_000_000);
  expect(photo.includes("KOLKATA")).toBe(true);

  // An ordinary phone connection on a busy ground: 750 kbit/s up, 150 ms away.
  const network = await context.newCDPSession(page);
  await network.send("Network.enable");
  await network.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 200_000, uploadThroughput: 94_000 });
  const add = page.getByRole("button", { name: "Add to gallery" });
  await expect(add).toBeDisabled();
  await page.getByLabel("Pictures", { exact: true }).and(page.locator("input")).setInputFiles({ name: "IMG_1.jpg", mimeType: "image/jpeg", buffer: photo });
  await expect(add).toBeEnabled({ timeout: 30_000 });
  await page.getByLabel("Caption (optional)").fill("Warm-up");
  await shot(page, "gallery-add", false);
  const started = Date.now();
  await add.click();
  await expect(page.getByText("Picture added")).toBeVisible({ timeout: 45_000 });
  info.annotations.push({ type: "upload", description: `${photo.length} bytes, sent in ${Date.now() - started} ms` });
  await expect(tiles(page)).toHaveCount(11);
  await expect(tiles(page).first()).toContainText("Warm-up");
  await network.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

  // Turned upright, light, and without the place it was taken.
  const [row] = await sql<{ width: number; height: number; small_path: string; large_path: string }>("select * from public.gallery_photos");
  expect([row!.width / row!.height, row!.height <= 1600]).toEqual([expect.closeTo(0.75, 2), true]);
  for (const [name, most] of [[row!.small_path, 60_000], [row!.large_path, 330_000]] as const) {
    const file = await (await page.request.get(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/gallery/${name}`)).body();
    expect(file.length).toBeGreaterThan(2000);
    expect(file.length).toBeLessThanOrEqual(most);
    for (const hidden of ["Exif", "KOLKATA"]) expect(file.includes(hidden)).toBe(false);
  }

  // The open page of a viewer follows by itself.
  await expect(tiles(visitor)).toHaveCount(11, { timeout: 20_000 });
  await shot(page, "gallery-admin");

  const dialog = page.getByRole("dialog");
  await page.getByRole("button", { name: "Edit Warm-up" }).click();
  await dialog.getByLabel("Caption").fill("Toss");
  await dialog.getByRole("button", { name: "Save caption" }).click();
  await expect(tiles(page).first()).toContainText("Toss");
  await expect(tiles(visitor).first()).toContainText("Toss", { timeout: 20_000 });
  await page.getByRole("button", { name: "Edit Toss" }).click();
  await dialog.getByRole("button", { name: "Delete" }).click();
  await dialog.getByRole("button", { name: "Delete for everyone" }).click();
  await expect(tiles(page)).toHaveCount(10);
  await expect(tiles(visitor)).toHaveCount(10, { timeout: 20_000 });
  expect((await sql("select action from public.audit_log order by id")).map((l) => l.action)).toEqual(["add_picture", "edit_caption", "delete_picture"]);
});

test("a file that isn't a picture is refused, and a lost connection can be tried again", async ({ context, baseURL }) => {
  await addSession(context, admin, baseURL!);
  const page = await context.newPage();
  await page.goto("/gallery");
  const input = page.locator("input[type=file][multiple]");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  await input.setInputFiles([
    { name: "notes.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not a picture") },
    { name: "one.png", mimeType: "image/png", buffer: png }, { name: "two.png", mimeType: "image/png", buffer: png },
  ]);
  await expect(page.getByRole("alert").filter({ hasText: "We couldn't open notes.jpg" })).toBeVisible();
  const ready = page.getByRole("list", { name: "Ready to add" }).getByRole("listitem");
  await expect(ready).toHaveCount(2);
  await ready.nth(1).getByRole("button", { name: "Leave this one out" }).click();
  await ready.getByLabel("Caption").fill("Dot");

  await context.setOffline(true);
  await page.getByRole("button", { name: "Add to gallery" }).click();
  await expect(ready).toContainText("This didn't upload.");
  await context.setOffline(false);
  await page.getByRole("button", { name: "Add to gallery" }).click();
  await expect(tiles(page).filter({ hasText: "Dot" })).toHaveCount(1);
  await expect(ready).toHaveCount(0);
});

test("a picture opens large, turns by key, button and swipe, and gives the focus back", async ({ page }, info) => {
  const large: string[] = [];
  page.on("request", (r) => { if (/\/(posters|trophies)\//.test(r.url())) large.push(new URL(r.url()).pathname); });
  await page.goto("/gallery");
  await expect(tiles(page)).toHaveCount(10);
  // Never cropped: each picture has its own shape.
  const shapes = await tiles(page).locator("img").evaluateAll((all) => all.map((i) => Math.abs(i.clientWidth / i.clientHeight - Number(i.getAttribute("width")) / Number(i.getAttribute("height")))));
  expect(Math.max(...shapes)).toBeLessThan(0.02);
  await page.waitForLoadState("networkidle");
  expect(large).toEqual([]); // only small copies so far
  await shot(page, "gallery");
  await check(page);

  const caption = tiles(page).first().getByText("Gooners FC");
  const away = () => caption.evaluate((el) => new DOMMatrix(getComputedStyle(el.parentElement!).transform).m42);
  if (info.project.name === "phone") expect(await away()).toBe(0);
  else {
    expect(await away()).toBeGreaterThan(30);
    await tiles(page).first().hover();
    await expect.poll(away).toBe(0);
  }

  const opener = page.getByRole("button", { name: "Open Gooners FC" });
  await opener.click();
  const viewer = page.getByRole("dialog", { name: "Picture" });
  await expect(viewer.getByRole("img", { name: "Gooners FC" })).toBeVisible();
  await expect.poll(() => large).toEqual(["/posters/gooners.webp"]);
  await shot(page, "gallery-open", false);
  await check(page);
  await page.keyboard.press("ArrowRight");
  await expect(viewer).toContainText("Trophies are here");
  await viewer.getByRole("button", { name: "Next picture" }).click();
  await expect(viewer).toContainText("Revengers FC");
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowLeft");
  await expect(viewer).toContainText("10 of 10"); // round to the last
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => document.activeElement === document.body || !!document.activeElement?.closest("dialog"))).toBe(true);
  }

  if (info.project.name === "phone") {
    const box = (await viewer.locator("img").boundingBox())!;
    const touch = await page.context().newCDPSession(page);
    const y = box.y + box.height / 2;
    const swipe = async (from: number, to: number) => {
      await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: from, y }] });
      for (let i = 1; i <= 5; i++) await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: from + ((to - from) * i) / 5, y }] });
      await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    };
    await swipe(300, 100);
    await expect(viewer).toContainText("1 of 10");
    await swipe(100, 300);
    await expect(viewer).toContainText("10 of 10");
    await swipe(200, 180); // too short
    await expect(viewer).toContainText("10 of 10");
  }
  await page.keyboard.press("Escape");
  await expect(viewer).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test("a hidden poster is gone from the page and its source", async ({ page, context, baseURL }, info) => {
  await sql("update public.teams set poster_hidden = true where id = 4");
  if (info.project.name === "phone") await page.setViewportSize({ width: 360, height: 740 });
  await addSession(context, admin, baseURL!);
  await page.goto("/gallery");
  await expect(tiles(page)).toHaveCount(9);
  for (const url of ["/gallery", "/gallery/latest"]) {
    const text = await (await page.request.get(url)).text();
    expect(text).toContain("gooners");
    expect(text).not.toContain("inter-mommy");
  }
  await check(page); // with the admin's controls
});
