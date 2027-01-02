import { expect, test, type Page } from "@playwright/test";
import type { AppUser } from "@/lib/server/roles";
import { resetDb, sql } from "../helpers/db";
import { addEvents, createSquads, createUser, playMatch, type Squads } from "../helpers/factories";

test.describe.configure({ timeout: 180_000 });

const FIRST_VISIT = { timeout: 20_000 }; // the first visit compiles the page
const SOON = { timeout: 10_000 };
const isPhone = () => test.info().project.name === "phone";
const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-${test.info().project.name}.png` });
};
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const step = (fn: string, matchId: number, adminId: string) =>
  sql(`select public.${fn}($1, (select version from public.matches where id = $1), $2)`, [matchId, adminId]);
/** The first moment when nothing is served from data made before the last change. */
const settle = (page: Page) => page.waitForTimeout(1100);

let admin: AppUser, squads: Squads;
test.beforeEach(async () => {
  await resetDb();
  admin = await createUser("admin");
  squads = await createSquads();
});

/** How far the two teams of a row stand from their places, in px. Both are 0 once they have met. */
const away = (page: Page, match: number) =>
  page.locator(`#match-${match} [data-fixture-side]`).evaluateAll((sides) => sides.map((el) => Math.round(new DOMMatrix(getComputedStyle(el).transform).e)));
/** Scrolls until the row is this far down the screen, and waits for the frame that follows. */
const topTo = (page: Page, match: number, share: number) =>
  page.locator(`#match-${match}`).evaluate(async (el, at) => {
    window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - innerHeight * at, behavior: "instant" });
    for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
  }, share);

test("in each row the two teams come in from the sides and meet, and the page never scrolls sideways", async ({ page }) => {
  await playMatch(1, "finished", admin, { home: 2, away: 1 });
  await settle(page);
  for (const width of isPhone() ? [360, 390] : [1366]) {
    await page.setViewportSize({ width, height: isPhone() ? 780 : 768 });
    await page.goto("/matches", FIRST_VISIT);
    await topTo(page, 7, 0.97);
    const [home, guest] = await away(page, 7);
    expect(home).toBeLessThan(-60);
    expect(guest).toBeGreaterThan(60);
    expect(await sideways(page)).toBeLessThanOrEqual(0);
    await topTo(page, 7, 0.8);
    const [closer] = await away(page, 7);
    expect(closer).toBeGreaterThan(home!);
    expect(closer).toBeLessThan(0);
    await shot(page, `matches-meeting-${width}`);
    await topTo(page, 7, 0.55);
    expect(await away(page, 7)).toEqual([0, 0]);

    // The keyboard may leave a row at the bottom edge, and it must be readable there.
    await topTo(page, 7, 0.97);
    await page.locator("#match-6 a").evaluate((el: HTMLElement) => el.focus({ preventScroll: true }));
    await page.keyboard.press("Tab");
    await expect(page.locator("#match-7 a")).toBeFocused();
    expect(await away(page, 7)).toEqual([0, 0]);
  }
});

test("a late day shows expected times, with lunch and the break in their places", async ({ page }) => {
  await sql("update public.matches set delay_min = 10 where id = 2");
  await sql("update public.matches set planned_at = planned_at + interval '10 years'"); // the cup is over, and this is about the morning before it
  await settle(page);
  await page.goto("/matches", FIRST_VISIT);
  await expect(page.locator("#match-1")).toContainText("9:20");
  await expect(page.locator("#match-2")).toContainText("About10:05");
  await expect(page.locator("#match-2")).toContainText("was 9:55");
  const day = await page.locator("ol").first().locator("> li").allInnerTexts();
  expect(day).toHaveLength(15);
  expect(day[7]).toMatch(/^Lunch/);
  expect(day[10]).toMatch(/^Break/);
});

for (const [name, use] of [["with reduced motion", { contextOptions: { reducedMotion: "reduce" } }], ["without JavaScript", { javaScriptEnabled: false }]] as const) {
  test.describe(name, () => {
    test.use(use);

    test("the matches and the bracket are all there", async ({ page }) => {
      await page.goto("/matches", FIRST_VISIT);
      const row = page.locator("#match-1");
      await row.scrollIntoViewIfNeeded();
      await expect(row.getByText("Inter Mommy")).toBeInViewport();
      await expect(row.getByText("Gooners FC")).toBeInViewport();
      const final = page.locator("[data-bracket-place='13-away']");
      await final.scrollIntoViewIfNeeded();
      await expect(final).toBeInViewport();
      await expect(final).toHaveText("Winner of Qualifier 2");
      if (name === "with reduced motion") {
        await topTo(page, 7, 0.95);
        expect(await away(page, 7)).toEqual([0, 0]);
        if (!isPhone()) {
          await expect(page.getByTestId("bracket-lines").locator("path")).toHaveCount(4);
          await expect(page.getByTestId("bracket-lines").locator("span")).toBeHidden();
        }
      }
    });
  });
}

test("the bracket joins up, and a team that advances slides into its place without disturbing the reader", async ({ page }) => {
  for (let id = 1; id <= 9; id++) await playMatch(id, "finished", admin, { home: 10 - id });
  await sql("select public.confirm_bracket($1::smallint[], $2)", [[4, 1, 6, 2], admin.id]);
  await playMatch(10, "second_half", admin, { home: 1 });
  await settle(page);
  await page.goto("/matches", FIRST_VISIT);
  const place = (name: string) => page.locator(`[data-bracket-place='${name}']`);
  await expect(place("10-home")).toContainText("Inter Mommy");
  await expect(place("13-home")).toHaveText("Winner of Qualifier 1");
  await expect(place("13-home")).toHaveCSS("background-color", "rgb(245, 184, 46)");
  await expect(place("12-home")).toHaveCSS("background-color", "rgb(13, 38, 89)");

  const lines = page.getByTestId("bracket-lines");
  if (isPhone()) {
    await expect(lines).toBeHidden();
    const tops = await Promise.all(["10-home", "11-home", "12-home", "13-home"].map(async (p) => (await place(p).boundingBox())!.y));
    expect(tops).toEqual([...tops].sort((a, b) => a - b));
  } else {
    // Not drawn until seen.
    await expect(lines.locator("[data-seen]")).toHaveCount(0);
  }
  await page.getByRole("link", { name: "Road to the Final" }).click();
  if (!isPhone()) {
    await expect(lines.locator("[data-seen]")).toHaveCount(1);
    await page.waitForTimeout(1600);
    // Each line ends at the left edge of the place it leads to.
    for (const [i, to] of ["13-home", "12-home", "12-away", "13-away"].entries()) {
      const end = await lines.locator("path").nth(i).evaluate((el: SVGPathElement) => {
        const { x, y } = el.getPointAtLength(el.getTotalLength()).matrixTransform(el.getScreenCTM()!);
        return { x, y };
      });
      const box = (await place(to).boundingBox())!;
      expect(Math.abs(end.x - box.x), to).toBeLessThan(2);
      expect(Math.abs(end.y - (box.y + box.height / 2)), to).toBeLessThan(2);
    }
    expect(await sideways(page)).toBeLessThanOrEqual(0);
  }
  await shot(page, "bracket");

  // Remember which places move, and where the reader was.
  await page.evaluate(() => {
    const moved = ((window as unknown as { moved: string[] }).moved = []) as string[];
    const real = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      if (this instanceof HTMLElement && this.dataset.bracketPlace) moved.push(this.dataset.bracketPlace);
      return real.apply(this, args);
    };
  });
  const title = page.getByRole("heading", { name: "Road to the Final" });
  const before = (await title.boundingBox())!.y;
  await step("end_second_half", 10, admin.id);
  await expect(place("13-home")).toHaveText("Inter Mommy", SOON);
  await expect(place("12-home")).toHaveText("NP Oh Yeah FC");
  await expect(page.getByRole("status").filter({ hasText: "Inter Mommy are in the Final." })).toBeAttached();
  await page.waitForTimeout(1500);
  const moved = () => page.evaluate(() => (window as unknown as { moved: string[] }).moved);
  expect((await moved()).sort()).toEqual(["12-home", "13-home"]);
  await expect(place("13-home")).toHaveCSS("transform", "none");
  expect(Math.abs((await title.boundingBox())!.y - before)).toBeLessThan(3);
  if (!isPhone()) await expect(lines.locator("[data-seen]")).toHaveCount(1);
  await shot(page, "bracket-advanced");

  // Later news moves nobody again.
  await playMatch(11, "first_half", admin, { home: 1 });
  await expect(place("11-home").locator("..")).toContainText("Live", SOON);
  await page.waitForTimeout(500);
  expect((await moved()).sort()).toEqual(["12-home", "13-home"]);
});

test("Man of the Match shows on the match page once announced, and never before", async ({ page }) => {
  const player = squads[4].playerIds[3];
  await sql("update public.players set name = 'Secret Medal' where id = $1", [player]);
  await playMatch(1, "second_half", admin, { home: 1 });
  await settle(page);
  await page.goto("/matches/1?tab=lineups", FIRST_VISIT);
  await expect(page.getByRole("tab", { selected: true })).toHaveText("Line-ups");
  await expect(page.getByTestId("motm")).toHaveCount(0);

  await step("end_second_half", 1, admin.id);
  await expect(page.getByTestId("motm")).toContainText("To be announced", SOON);
  await sql("insert into public.awards (kind, match_id, player_id) values ('motm', 1, $1)", [player]);
  await settle(page);
  const html = await (await page.request.get("/matches/1")).text();
  // The name is in the squad, but nothing may tie it to the award.
  expect(html).toContain("To be announced");
  expect(await (await page.request.get("/awards/latest")).text()).not.toContain("Secret Medal");
  await expect(page.getByTestId("motm")).not.toContainText("Secret Medal");

  await sql("update public.awards set announced_at = now() where match_id = 1");
  await expect(page.getByTestId("motm")).toContainText("Secret Medal", { timeout: 15_000 });
  await expect(page.locator("[data-testid=motm][data-fresh]")).toHaveCount(1);
  await expect(page.getByRole("tab", { selected: true })).toHaveText("Line-ups"); // the reader's tab is kept
  await page.waitForTimeout(1200);
  await shot(page, "motm");
  await page.reload();
  await expect(page.getByTestId("motm")).toContainText("Secret Medal");
  await page.waitForLoadState("networkidle").catch(() => {}); // the stream stays open
  await expect(page.locator("[data-fresh]")).toHaveCount(0);
});

test("match, player and leaders pages fit the screen, and a goal keeps the open tab and the place", async ({ page }) => {
  await playMatch(1, "first_half", admin, { home: 1 });
  await sql("update public.match_events set player_id = $1 where match_id = 1", [squads[4].playerIds[3]]);
  await settle(page);
  for (const width of isPhone() ? [360, 390] : [1366]) {
    await page.setViewportSize({ width, height: isPhone() ? 780 : 768 });
    for (const path of ["/matches/1?tab=events", "/matches/1?tab=stats", "/matches/1?tab=players", `/players/${squads[4].playerIds[3]}`, "/leaders", "/table", "/nothing-here", "/matches/1?tab=lineups"]) {
      await page.goto(path, FIRST_VISIT);
      await expect(page.getByRole("heading", { level: 1 })).toBeAttached();
      expect(await sideways(page), `${path} at ${width}`).toBeLessThanOrEqual(0);
    }
  }
  const bench = page.getByRole("heading", { name: "Gooners FC bench" });
  await bench.scrollIntoViewIfNeeded();
  const before = (await bench.boundingBox())!.y;
  await addEvents(1, 5, "goal", 1, admin);
  await expect(page.getByText("Inter Mommy 1, Gooners FC 1").first()).toBeAttached(SOON);
  await page.waitForTimeout(2500); // the goal's own moment
  await expect(page.getByRole("tab", { selected: true })).toHaveText("Line-ups");
  expect(Math.abs((await bench.boundingBox())!.y - before)).toBeLessThan(3);
});

test("the organizers page shows everyone with a photo, whoever is looking", async ({ page }) => {
  await page.goto("/organizers", FIRST_VISIT);
  await expect(page.getByRole("heading", { level: 1, name: "Organizers" })).toBeVisible();
  await expect(page.locator("main h2")).toHaveText(["Head Organizer", "Co-Organizers", "Ground Volunteers", "Tech Coordinator", "Patron"]);
  for (const goTo of ["Go to Deepro when", "Go to Joydeep when"]) await expect(page.getByRole("heading", { level: 3, name: goTo })).toBeVisible();
  await expect(page.getByText("Someone is hurt or feeling unwell")).toBeVisible();
  for (const name of ["Deepro Sarkar", "Pathikrit Patra", "Arkaprabha Mandal", "Avinaba Mitra", "Arkadeep Nandi", "Gourav Nath", "Joydeep Mondal", "Chandrajit Ghosh"]) {
    await expect(page.locator("main p", { hasText: new RegExp(`^${name}$`) })).toBeVisible();
  }
  const photos = page.locator("main img");
  await expect(photos).toHaveCount(8);
  for (const photo of await photos.all()) {
    await photo.scrollIntoViewIfNeeded();
    await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThanOrEqual(600);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/organizers-${test.info().project.name}.png`, fullPage: true });
});
