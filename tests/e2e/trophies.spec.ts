import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import type { AppUser } from "@/lib/server/roles";
import { resetDb, sql } from "../helpers/db";
import { createSquads, createUser, playMatch, type Squads } from "../helpers/factories";

test.describe.configure({ timeout: 180_000 });

const EIGHT = [
  ["winner", "Winner"], ["runner-up", "Runner-up"], ["mvp", "MVP"], ["golden-boot", "Golden Boot"], ["golden-glove", "Golden Glove"],
  ["playmaker", "Best Playmaker"], ["defender", "Best Defender"], ["motm", "Man of the Match"],
] as const;
const FIRST_VISIT = { timeout: 30_000 };
const HINT = "Drag the trophy to turn it. Double tap to put it back.";

const stage = (page: Page) => page.getByTestId("trophy-stage");
const canvas = (page: Page) => stage(page).locator("canvas");
const in3d = (page: Page) => expect(stage(page)).toHaveAttribute("data-shown", "3d", FIRST_VISIT);
const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-${test.info().project.name}.png` });
};
/** What the trophy looks like now, with the mist behind it held still. */
const look = (page: Page) => canvas(page).screenshot({ animations: "disabled" });
/** Waits until it has stopped moving, and returns how it looks then. */
async function still(page: Page) {
  let now = await look(page);
  await expect.poll(async () => {
    const before = now;
    now = await look(page);
    return now.equals(before);
  }, { timeout: 20_000 }).toBe(true);
  return now;
}
const middle = async (page: Page) => {
  const box = (await canvas(page).boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, box };
};
const collectErrors = (page: Page) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  return errors;
};

let admin: AppUser, squads: Squads;
test.beforeAll(async () => {
  await resetDb();
  admin = await createUser("admin");
  squads = await createSquads();
});

test("all eight draw, and lead round to each other and back to Awards", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/awards/winner", FIRST_VISIT);
  for (const [i, [kind, name]] of EIGHT.entries()) {
    await expect(page).toHaveURL(new RegExp(`/awards/${kind}$`), FIRST_VISIT);
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
    await in3d(page);
    await expect(page.getByText(HINT)).toBeVisible();
    await expect(page.getByRole("application", { name: `${name} trophy in 3D` })).toBeVisible();
    await expect(page.getByRole("img", { name: `${name} trophy` })).toBeHidden();
    await expect(stage(page).locator("canvas")).toHaveCount(1);
    await page.waitForTimeout(500); // the picture fades
    await shot(page, `trophy-${kind}`);
    await expect(page.getByRole("link", { name: `Previous: ${EIGHT.at(i - 1)![1]}` })).toBeVisible();
    const graphics = await canvas(page).evaluateHandle((el: HTMLCanvasElement) => el.getContext("webgl2")!);
    await page.getByRole("link", { name: `Next: ${EIGHT[(i + 1) % 8]![1]}` }).click();
    // Leaving gives the graphics memory back at once.
    await expect.poll(() => graphics.evaluate((gl) => gl.isContextLost()), FIRST_VISIT).toBe(true);
  }
  await expect(page).toHaveURL(/\/awards\/winner$/, FIRST_VISIT);
  await expect(page.getByText("An initiative of MB22 Batch, RKMV").first()).toBeVisible();
  await page.getByRole("link", { name: "Back to awards" }).click();
  await expect(page).toHaveURL(/\/awards$/, FIRST_VISIT);
  expect(errors).toEqual([]);
});

test("an unknown trophy is a proper 404", async ({ page }) => {
  for (const wrong of ["cup", "Winner", "winner/x"]) expect((await page.goto(`/awards/${wrong}`, FIRST_VISIT))!.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "That one went wide" })).toBeVisible();
});

test("dragging and the arrow keys turn it, and a double tap or Home puts it back", async ({ browser, baseURL }, info) => {
  // One pixel for each pixel, because on a slow computer a sharper trophy is redrawn with fewer, and then looks different.
  const page = await (await browser.newContext({ ...info.project.use, baseURL, deviceScaleFactor: 1, reducedMotion: "reduce" })).newPage();
  await page.goto("/awards/mvp", FIRST_VISIT);
  await in3d(page);
  await page.waitForTimeout(500);
  const start = await still(page); // reduced motion: it does not turn by itself
  await page.waitForTimeout(500);
  expect((await look(page)).equals(start)).toBe(true);

  const { x, y } = await middle(page);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 90, y + 40, { steps: 5 });
  await page.mouse.up();
  const turned = await still(page);
  expect(turned.equals(start)).toBe(false);
  await shot(page, "trophy-turned");
  await page.mouse.dblclick(x, y);
  expect((await still(page)).equals(start)).toBe(true);

  await canvas(page).focus();
  for (const key of ["ArrowRight", "ArrowUp"]) {
    const before = await still(page);
    await page.keyboard.press(key);
    expect((await still(page)).equals(before)).toBe(false);
  }
  await page.keyboard.press("Home");
  await canvas(page).evaluate((el) => el.blur()); // the focus ring is in the picture too
  expect((await still(page)).equals(start)).toBe(true);
  await page.context().close();
});

test("it turns by itself until it is touched", async ({ page }) => {
  await page.goto("/awards/mvp", FIRST_VISIT);
  await in3d(page);
  const before = await look(page);
  await expect.poll(async () => (await look(page)).equals(before)).toBe(false);
  const { x, y } = await middle(page);
  await page.mouse.click(x, y);
  await still(page);
});

test("a finger on the trophy turns it, and a finger beside it scrolls the page", async ({ page }) => {
  test.skip(test.info().project.name !== "phone", "touch only");
  await page.goto("/awards/mvp", FIRST_VISIT);
  await in3d(page);
  const { x, y, box } = await middle(page);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", points: { x: number; y: number }[]) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points });
  const swipeUp = async (fromX: number) => {
    await touch("touchStart", [{ x: fromX, y }]);
    for (let i = 1; i <= 10; i++) await touch("touchMove", [{ x: fromX, y: y - i * 15 }]);
    await touch("touchEnd", []);
    await page.waitForTimeout(300);
  };
  await swipeUp(x);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  const turned = await still(page); // touched, so it no longer turns by itself
  for (let i = 0; i < 2; i++) {
    await touch("touchStart", [{ x, y }]);
    await touch("touchEnd", []);
  }
  expect((await still(page)).equals(turned)).toBe(false); // the double tap put it back
  await swipeUp(box.x + 12);
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(50);
});

test("without WebGL, or when it is lost, the picture stays and nothing goes wrong", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/awards/defender", FIRST_VISIT);
  await in3d(page);
  const picture = page.getByRole("img", { name: "Best Defender trophy" });
  await canvas(page).evaluate((el: HTMLCanvasElement) => el.getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext());
  await expect(stage(page)).toHaveAttribute("data-shown", "picture");
  await expect(picture).toBeVisible();
  await expect(canvas(page)).toHaveCount(0);

  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return type.startsWith("webgl") ? null : Reflect.apply(real, this, [type, ...rest]);
    } as typeof real;
  });
  await page.reload();
  await expect(page.getByText("It can't be shown in 3D here, so this is its picture.")).toBeVisible(FIRST_VISIT);
  await expect(picture).toBeVisible();
  await shot(page, "trophy-picture");
  expect(errors).toEqual([]);
});

test("only the trophy pages download the 3D code", async ({ page }) => {
  const scripts = new Map<string, Promise<string>>();
  page.on("response", (r) => {
    if (r.request().resourceType() === "script" || /\.js(\?|$)/.test(r.url())) scripts.set(r.url(), r.text().catch(() => ""));
  });
  /** Three.js names itself in its own code. */
  const with3d = async () => (await Promise.all([...scripts].map(async ([url, text]) => ((await text).includes("THREE.WebGLRenderer") ? url : "")))).filter(Boolean);
  for (const path of ["/", "/table", "/matches", "/matches/1", "/teams", "/teams/4", "/leaders", "/awards", "/gallery", "/login"]) {
    await page.goto(path, FIRST_VISIT);
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight)); // links that come into view are fetched ahead
    await page.waitForTimeout(1500);
    expect(scripts.size, `${path} loads scripts`).toBeGreaterThan(0);
    expect(await with3d(), `3D code on ${path}`).toEqual([]);
  }
  // The same check does find it where it belongs.
  await page.goto("/awards/winner", FIRST_VISIT);
  await in3d(page);
  expect((await with3d()).length).toBeGreaterThan(0);
});

test("cards on Awards and home lead to their trophies, and a tilt-drag does not", async ({ page }) => {
  await page.goto("/awards", FIRST_VISIT);
  const card = (kind: string) => page.getByTestId(`award-${kind}`).getByRole("link");
  for (const [kind, name] of EIGHT.slice(0, 7)) {
    await expect(card(kind)).toHaveAttribute("href", `/awards/${kind}`);
    await expect(card(kind)).toHaveAccessibleName(new RegExp(`^Open in 3D ${name}`));
  }
  await expect(page.getByRole("link", { name: "Open the trophy in 3D" })).toHaveAttribute("href", "/awards/motm");
  await card("mvp").scrollIntoViewIfNeeded();
  const box = (await card("mvp").boundingBox())!;
  await page.mouse.move(box.x + 40, box.y + 60);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + 60, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(800);
  await expect(page).toHaveURL(/\/awards$/);
  await shot(page, "awards-links");
  await card("mvp").click();
  await expect(page).toHaveURL(/\/awards\/mvp$/, FIRST_VISIT);

  await page.goto("/", FIRST_VISIT);
  const row = page.getByRole("region", { name: "What they're playing for" });
  for (const [kind, name] of EIGHT.slice(0, 4)) {
    await expect(row.getByTestId(`award-${kind}`).getByRole("link")).toHaveAttribute("href", `/awards/${kind}`);
    await expect(row.getByRole("heading", { level: 3, name })).toHaveCount(1);
  }
  await row.scrollIntoViewIfNeeded();
  await page.waitForTimeout(1300);
  await shot(page, "home-row");
});

test("a trophy page says who won only once it is announced, and meets WCAG AA", async ({ page }) => {
  const player = squads[4].playerIds[3]!;
  await sql("update public.players set name = 'Secret Winner' where id = $1", [player]);
  const save = (kind: string, matchId: number | null, announce: boolean, seen: string | null = null) =>
    sql("select public.save_award($1, $2::smallint, null, $3, null, $4, $5::timestamptz, $6)", [kind, matchId, player, announce, seen, admin.id]);
  await save("mvp", null, false);
  await page.waitForTimeout(1100); // the server may reuse data for a second
  await page.goto("/awards/mvp", FIRST_VISIT);
  await expect(page.getByText("To be announced")).toBeVisible();
  const source = await (await page.request.get("/awards/mvp")).text();
  expect(source).not.toContain("Secret Winner");
  expect(source).not.toContain(player);

  await sql("update public.awards set announced_at = now() where kind = 'mvp'");
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByText("Secret Winner")).toBeVisible({ timeout: 10_000 }); // on the open page, by itself
  await playMatch(1, "finished", admin, { home: 1 });
  await save("motm", 1, true);

  if (test.info().project.name === "phone") await page.setViewportSize({ width: 360, height: 740 });
  for (const path of ["/awards/mvp", "/awards/motm"]) {
    await page.goto(path, FIRST_VISIT);
    await in3d(page);
    await expect(page.getByText("Secret Winner")).toBeVisible();
    await page.waitForTimeout(500);
    await shot(page, `won-${path.split("/")[2]}`);
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).exclude("nextjs-portal").analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  }
});
