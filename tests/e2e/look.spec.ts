import { expect, test, type Page } from "@playwright/test";
import { resetDb, sql } from "../helpers/db";
import { createSquads, createUser, playMatch } from "../helpers/factories";

test.describe.configure({ timeout: 180_000 });

const FIRST_VISIT = { timeout: 20_000 };
const SOON = { timeout: 10_000 };
const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-${test.info().project.name}.png` });
};
const step = (fn: string, matchId: number, adminId: string) =>
  sql(`select public.${fn}($1, (select version from public.matches where id = $1), $2)`, [matchId, adminId]);

/** Counts what plays from the first moment of every page load: goals named on the scoreboard, and teams climbing the table. */
type Played = { goals: string[]; climbs: string[] };
const watchMotion = (page: Page) =>
  page.addInitScript(() => {
    const played: Played = { goals: [], climbs: [] };
    (window as unknown as { played: Played }).played = played;
    new MutationObserver((changes) => {
      for (const node of changes.flatMap((c) => [...c.addedNodes])) {
        if (!(node instanceof HTMLElement)) continue;
        if (node.dataset.climbed) played.climbs.push(node.dataset.climbed);
        if (node.closest("[data-scoreboard]") && node.textContent?.includes("Goal!")) played.goals.push(node.textContent);
      }
    }).observe(document, { childList: true, subtree: true });
  });
const played = (page: Page) => page.evaluate(() => (window as unknown as { played: Played }).played);

/** Match 2 is over, match 1 is live with goals from both sides. */
async function liveMatch() {
  await resetDb();
  const admin = await createUser("admin");
  const squads = await createSquads();
  await playMatch(2, "finished", admin, { home: 2, away: 1 });
  await playMatch(1, "first_half", admin);
  const goal = (team: 4 | 5, player: number, minute: number) =>
    sql("select public.record_event(gen_random_uuid(), 1::smallint, $1::smallint, 'goal', $2, null, 1::smallint, $3, now(), $4)", [team, squads[team].playerIds[player], minute * 60_000, admin.id]);
  await goal(4, 3, 3);
  await goal(5, 4, 8);
  await sql("update public.matches set h1_started_at = now() - interval '10 minutes' where id = 1");
  return { admin, goal };
}

test("the scoreboard and the whole points table show without scrolling during a match", async ({ page }) => {
  await liveMatch();
  await page.waitForTimeout(1100); // the server may reuse data for a second
  const phone = test.info().project.name === "phone";
  for (const [width, height] of phone ? [[390, 844], [360, 800]] as const : [[1366, 768]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto("/", FIRST_VISIT);
    await expect(page.getByTestId("match-clock")).toBeVisible();
    await expect(page.getByTestId("rail-chip")).toHaveCount(2);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1300); // the floodlights
    await shot(page, `live-${width}`);
    const bottom = phone ? (await page.getByRole("navigation", { name: "Main" }).boundingBox())!.y : height;
    const board = (await page.locator("[data-scoreboard]").boundingBox())!;
    const rows = await Promise.all((await page.locator("tr[data-team-id]").all()).map(async (r) => (await r.boundingBox())!));
    expect(await page.evaluate(() => scrollY)).toBe(0);
    expect(board.y).toBeGreaterThan(0);
    expect(rows).toHaveLength(6);
    // Every team on the 390x844 phone the design is drawn for; at least the top of the table elsewhere.
    const last = width === 390 ? rows[5]! : rows[1]!;
    expect(last.y + last.height, `${width}x${height}`).toBeLessThanOrEqual(bottom);
    expect(board.y + board.height).toBeLessThan(rows[0]!.y);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  }
});

test("a goal and a table change each play once, and never for old news", async ({ page }) => {
  const { admin, goal } = await liveMatch();
  await page.waitForTimeout(1100);
  await watchMotion(page);
  await page.goto("/", FIRST_VISIT);
  await expect(page.getByText("Inter Mommy 1, Gooners FC 1").first()).toBeAttached();
  await page.waitForTimeout(7000); // long enough for another update
  expect(await played(page)).toEqual({ goals: [], climbs: [] });

  await goal(4, 3, 10);
  await expect(page.getByText("Inter Mommy 2, Gooners FC 1").first()).toBeAttached(SOON);
  await expect.poll(async () => (await played(page)).goals.length, SOON).toBe(1);
  await page.waitForTimeout(700);
  await shot(page, "goal");
  await page.waitForTimeout(7000);
  expect(await played(page)).toEqual({ goals: [expect.stringContaining("Player 4-4")], climbs: [] });
  await expect(page.locator("[data-side=home]")).toHaveText("2");

  // Full time: Inter Mommy join Revengers on 4 points. The home page changes state under the moving rows.
  const order = () => page.locator("tr[data-team-id]").evaluateAll((rows) => rows.map((r) => (r as HTMLElement).dataset.teamId!));
  const before = await order();
  for (const fn of ["end_first_half", "start_second_half", "end_second_half"]) await step(fn, 1, admin.id);
  await expect(page.getByRole("heading", { level: 1, name: "Full time" })).toBeVisible(SOON);
  await expect.poll(async () => (await played(page)).climbs.length, SOON).toBeGreaterThan(0);
  await shot(page, "climb");
  await page.waitForTimeout(7000);
  const after = await order();
  const climbed = after.filter((id, i) => i < before.indexOf(id));
  expect(climbed).toContain("4");
  const { goals, climbs } = await played(page);
  expect(goals).toHaveLength(1);
  expect([...climbs].sort()).toEqual([...climbed].sort());
  await expect(page.locator("[data-climbed]")).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Full time" })).toBeVisible();
  await page.waitForTimeout(7000);
  expect(await played(page)).toEqual({ goals: [], climbs: [] });
});

test.describe("with reduced motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("the lights stay still and nothing is hidden", async ({ page }) => {
    const { goal } = await liveMatch();
    await page.waitForTimeout(1100);
    await watchMotion(page);
    await page.goto("/", FIRST_VISIT);
    await expect(page.getByTestId("match-clock")).toBeVisible();
    const beams = page.getByTestId("stadium").locator("span").last();
    expect(await beams.evaluate((el) => [getComputedStyle(el).animationName, getComputedStyle(el).opacity])).toEqual(["none", "0.75"]);
    await goal(4, 3, 10);
    await expect(page.getByText("Inter Mommy 2, Gooners FC 1").first()).toBeAttached(SOON);
    await expect(page.getByText("Goal!")).toBeVisible();
    await expect(page.locator("[data-side=home]")).toHaveCSS("transform", "none");
  });
});

test("tapping a row on a phone shows the rest, and More leads everywhere else", async ({ page }) => {
  test.skip(test.info().project.name !== "phone", "laptops show it all at once");
  await liveMatch();
  await page.waitForTimeout(1100);
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/table", FIRST_VISIT);
  const row = page.locator("tr[data-team-id='2']");
  await expect(row.getByRole("button")).toHaveAttribute("aria-expanded", "false");
  await row.locator("td").last().click();
  await expect(row.getByRole("button")).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByText("Goals against")).toBeAttached();
  await expect(page.getByRole("link", { name: "See Khela Hobe Syndicate" })).toBeVisible();
  await shot(page, "row-open");

  await expect(page.getByRole("banner").getByRole("link", { name: "Log in" })).toBeInViewport({ ratio: 1 });
  await page.getByRole("button", { name: "More" }).click();
  const more = page.getByRole("dialog", { name: "More" });
  await expect(more.getByRole("link")).toHaveText(["Awards", "Gallery", "Organizers", "Rules", "Log in"]);
  await expect(more.getByRole("link", { name: "Rules" })).toHaveAttribute("href", "/teams#rules");
  await shot(page, "more");
  await more.getByRole("link", { name: "Awards" }).click();
  await expect(page).toHaveURL(/\/awards$/, FIRST_VISIT);
  await expect(more).toBeHidden();
  await expect(page.getByRole("contentinfo")).toContainText("An initiative of MB22 Batch, RKMV");
});

test("the menu lights the page you tapped at once, before it arrives", async ({ page }) => {
  await page.goto("/table", { timeout: 30_000 });
  await page.waitForLoadState("networkidle").catch(() => {}); // the live stream may keep it busy
  let letGo = () => {};
  const held = new Promise<void>((done) => { letGo = done; });
  await page.route(/\/matches(\?|$)/, async (route) => {
    if (!route.request().headers()["next-router-prefetch"]) await held;
    await route.continue();
  });
  const menu = page.getByRole("navigation", { name: "Main" });
  const colour = (name: string) => menu.getByRole("link", { name }).locator("span").first().evaluate((e) => getComputedStyle(e).color);
  const [lit, dark] = [await colour("Table"), await colour("Matches")];
  expect(lit).not.toBe(dark);
  await menu.getByRole("link", { name: "Matches" }).click();
  await page.mouse.move(5, 400); // a laptop's pointer lights a link too
  await expect.poll(() => colour("Matches")).toBe(lit);
  await expect.poll(() => colour("Table")).toBe(dark);
  expect(new URL(page.url()).pathname).toBe("/table");
  letGo();
  await expect(page).toHaveURL(/\/matches$/);
  await expect.poll(() => colour("Matches")).toBe(lit);
  await expect(menu.locator("[data-tapped]")).toHaveCount(0);
});
