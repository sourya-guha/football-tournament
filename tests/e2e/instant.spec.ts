import { expect, test, type Page } from "@playwright/test";
import type { AppUser } from "@/lib/server/roles";
import { resetDb, sql } from "../helpers/db";
import { addEvents, createSquads, createUser, playMatch } from "../helpers/factories";

test.describe.configure({ timeout: 180_000 });
const origin = `http://127.0.0.1:${process.env.PORT ?? 3101}`;
const FIRST_VISIT = { timeout: 20_000 }; // the first visit compiles the page

let admin: AppUser;
test.beforeEach(async () => {
  await resetDb();
  admin = await createUser("admin");
  await createSquads([4, 5]);
  await playMatch(1, "first_half", admin);
});

const score = (page: Page, home: number) => page.getByText(`Inter Mommy ${home}, Gooners FC 0`).first();
const warning = (page: Page) => page.getByText(/Can't reach the server/);
/** Saves a goal and returns how long it takes to show. */
async function goal(page: Page, home: number, limitMs: number) {
  await addEvents(1, 4, "goal", 1, admin);
  const saved = Date.now();
  await expect(score(page, home)).toBeAttached({ timeout: limitMs });
  return Date.now() - saved;
}
const report = (what: string, times: number[]) => {
  const text = `${what}: ${times.map((ms) => `${(ms / 1000).toFixed(1)} s`).join(", ")}`;
  test.info().annotations.push({ type: "times", description: text });
  console.log(`[${test.info().project.name}] ${text}`);
};

test("a goal shows within 3 seconds, and the page asks for little else", async ({ page }) => {
  await page.goto("/", FIRST_VISIT); // compiles the pages and the stream
  await expect(score(page, 0)).toBeAttached(FIRST_VISIT);
  const connected = page.waitForResponse("**/api/live/stream", FIRST_VISIT);
  await page.reload();
  expect((await connected).headers()["content-type"]).toContain("text/event-stream");
  await page.waitForTimeout(3000);

  const asked: string[] = [];
  page.on("request", (r) => { if (r.url().includes("/api/live")) asked.push(r.url().replace(origin, "")); });
  const times: number[] = [];
  for (let home = 1; home <= 6; home++) {
    times.push(await goal(page, home, 3000));
    await page.waitForTimeout(500 + Math.random() * 1500); // not in step with the server's clock
  }
  report("goal to screen", times);
  await page.waitForTimeout(6000); // longer than a poll
  expect(asked.length).toBeLessThanOrEqual(8);
  expect(asked.filter((u) => u.includes("?v=")).length).toBeGreaterThanOrEqual(6);
  await expect(warning(page)).toHaveCount(0);
});

test("every other event shows as fast as a goal", async ({ page }) => {
  await page.goto("/matches/1?tab=events", FIRST_VISIT);
  await expect(score(page, 0)).toBeAttached(FIRST_VISIT);
  await page.waitForTimeout(3000);
  const times: number[] = [];
  for (const [type, label] of [["yellow", "Yellow card"], ["corner", "Corner"], ["save", "Save"], ["foul", "Foul"], ["red", "Red card"]] as const) {
    await addEvents(1, 4, type, 1, admin);
    const saved = Date.now();
    await expect(page.getByRole("main").getByText(label, { exact: false }).first()).toBeAttached({ timeout: 3000 });
    times.push(Date.now() - saved);
    await page.waitForTimeout(500 + Math.random() * 1000);
  }
  report("other events to screen", times);
});

test("the leaders page follows by itself", async ({ page }) => {
  await page.goto("/leaders", FIRST_VISIT);
  await page.waitForTimeout(3000);
  const [player] = await sql<{ id: string; name: string }>("select id, name from public.players where team_id = 4 and jersey_no = 5");
  await expect(page.getByRole("main").getByText(player!.name)).toHaveCount(0);
  await sql("select public.record_event(gen_random_uuid(), 1::smallint, 4::smallint, 'goal', $1, null, 1::smallint, 60000, now(), $2)", [player!.id, admin.id]);
  await expect(page.getByRole("main").getByText(player!.name).first()).toBeVisible({ timeout: 8000 });
});

test("after a first visit, a lost connection shows our own page, which opens the site when it is back", async ({ page, context }) => {
  await page.goto("/", FIRST_VISIT);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await context.setOffline(true);
  await page.goto("/table");
  await expect(page.getByRole("heading", { name: "Connecting to the cup" })).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByRole("heading", { level: 1, name: "Table" })).toBeVisible({ timeout: 15_000 });
});

test("with the stream blocked, scores still update every 5 seconds and no error shows", async ({ page }) => {
  let blocked = 0;
  await page.route("**/api/live/stream", (route) => { blocked++; return route.abort(); });
  await page.goto("/", FIRST_VISIT);
  await expect(score(page, 0)).toBeAttached(FIRST_VISIT);
  const times: number[] = [];
  for (let home = 1; home <= 3; home++) {
    times.push(await goal(page, home, 8000));
    await expect(warning(page)).toHaveCount(0);
  }
  report("goal to screen without the stream", times);
  expect(blocked).toBeGreaterThanOrEqual(2);
  expect(blocked).toBeLessThanOrEqual(4);
  await expect(page.getByText(/error|went wrong/i)).toHaveCount(0);
});

test("a hidden page lets go of the stream, and catches up at once on return", async ({ page }) => {
  await page.goto("/", FIRST_VISIT);
  await expect(score(page, 0)).toBeAttached(FIRST_VISIT);
  const show = (state: string) => page.evaluate((s) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => s });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);
  await page.waitForTimeout(2000);
  let asked = 0;
  page.on("request", (r) => { if (r.url().includes("/api/live")) asked++; });
  await show("hidden");
  await addEvents(1, 4, "goal", 1, admin);
  await page.waitForTimeout(6000);
  expect(asked).toBe(0);
  await expect(score(page, 0)).toBeAttached();
  await show("visible");
  await expect(score(page, 1)).toBeAttached({ timeout: 2000 });
});
