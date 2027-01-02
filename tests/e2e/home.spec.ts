import { expect, test, type Page } from "@playwright/test";
import type { AppUser } from "@/lib/server/roles";
import { resetDb, sql } from "../helpers/db";
import { createSquads, createUser, playGroupStage, playMatch } from "../helpers/factories";

test.describe.configure({ timeout: 180_000 });

const FIRST_VISIT = { timeout: 30_000 };
const SOON = { timeout: 10_000 };
const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-${test.info().project.name}.png` });
};
const step = (fn: string, matchId: number, admin: AppUser) =>
  sql(`select public.${fn}($1, (select version from public.matches where id = $1), $2)`, [matchId, admin.id]);
/** The server may reuse data for a second. */
const settle = (page: Page) => page.waitForTimeout(1100);

const track = (page: Page) => page.getByTestId("parade").locator("> div");
/** How far the row has moved, in px, and the time of that frame. */
const where = (page: Page) =>
  track(page).evaluate((el) => new Promise<{ x: number; t: number; card: number }>((done) => requestAnimationFrame(() => done({
    x: -new DOMMatrix(getComputedStyle(el).transform).m41,
    t: Number(document.timeline.currentTime),
    card: (el.children[1] as HTMLElement).offsetLeft - (el.children[0] as HTMLElement).offsetLeft,
  }))));
const movedIn = async (page: Page, ms: number) => {
  const a = await where(page);
  await page.waitForTimeout(ms);
  return (await where(page)).x - a.x;
};
const matchCard = (page: Page, name: RegExp) => page.getByTestId("parade").getByRole("link", { name });

/** The headline is on the first screen, nothing covers it, and the table comes straight after it. */
async function scoreFirst(page: Page, heading: string | RegExp, headline: string) {
  await page.goto("/", FIRST_VISIT);
  await expect(page.getByRole("heading", { level: 1, name: heading })).toBeAttached(FIRST_VISIT);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  // All measured in one go, once the page has settled: the champion screen is built again for its ceremony.
  const measure = () => page.evaluate((selector) => {
    const el = document.querySelector(selector)!;
    const [board, table, row] = [el, document.querySelector("table")!, document.querySelector("[data-testid=parade]")!].map((e) => e.getBoundingClientRect());
    return {
      onScreen: board!.top > 0 && board!.bottom <= innerHeight,
      uncovered: el.contains(document.elementFromPoint(board!.left + board!.width / 4, board!.top + board!.height / 2)),
      tableStraightAfter: table!.top > board!.bottom && table!.top - board!.bottom < 260,
      matchesBelow: row!.top > table!.bottom,
      sideways: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    };
  }, headline);
  await expect.poll(measure, SOON).toEqual({ onScreen: true, uncovered: true, tableStraightAfter: true, matchesBelow: true, sideways: false });
}

test("the score is the first thing seen in every state, with the table under it", async ({ page }) => {
  await resetDb();
  const admin = await createUser("admin");
  await createSquads();
  await sql("update public.matches set planned_at = planned_at + interval '10 years'"); // the cup is over, and this is about the morning before it
  await settle(page);
  await scoreFirst(page, "Boots & Brotherhood Cup", "[data-scoreboard='1']");
  await expect(page.getByTestId("countdown")).toBeInViewport();
  await expect(page.getByTestId("cup-title")).toHaveText("RKMVNDP MB-22 Batch presentsBoots & Brotherhood CupSeason 1, 2027–2028");
  await expect(page.getByTestId("cup-title")).toBeInViewport({ ratio: 1 });
  const map = page.locator("main").getByRole("link", { name: "Bright Arena Football and Cricket Turf" });
  await expect(map).toBeVisible();
  const [board, kickoff, venue, table] = await Promise.all([page.locator("[data-scoreboard='1']"), page.getByText("first kickoff 9:20"), map, page.locator("table").first()].map(async (l) => (await l.boundingBox())!));
  expect(kickoff!.y).toBeGreaterThanOrEqual(board!.y + board!.height);
  expect(venue!.y).toBeGreaterThanOrEqual(kickoff!.y + kickoff!.height);
  expect(table!.y).toBeGreaterThan(venue!.y + venue!.height);
  await expect(map).toHaveAttribute("href", /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=Bright%20Arena/);
  await expect(page.getByRole("contentinfo")).toContainText("817 Fartabad Road, Garia");
  await shot(page, "state-before");

  await playMatch(1, "first_half", admin, { home: 1 });
  await settle(page);
  await scoreFirst(page, "Inter Mommy v Gooners FC, live", "[data-scoreboard='1']");
  await expect(page.getByTestId("cup-title")).toHaveCount(0);

  for (const fn of ["end_first_half", "start_second_half", "end_second_half"]) await step(fn, 1, admin);
  await settle(page);
  await scoreFirst(page, "Full time", "[data-scoreboard='1']");
  await expect(page.getByText("No match right now. Next is Match 2, about")).toBeInViewport();
  await shot(page, "state-between");

  await resetDb();
  await createUser("admin"); // the reset took the role away
  await createSquads();
  await playGroupStage(admin);
  await settle(page);
  await scoreFirst(page, "Break", "[data-scoreboard='10']");
  await expect(page.getByText("Play restarts")).toBeInViewport();
  await shot(page, "state-break");

  for (const [id, home, away] of [[10, 4, 1], [11, 5, 2], [12, 1, 5], [13, 4, 1]] as const) {
    await sql("update public.matches set home_team_id = $2, away_team_id = $3 where id = $1", [id, home, away]);
    await playMatch(id, "finished", admin, { home: 1 });
  }
  await settle(page);
  await scoreFirst(page, "Inter Mommy", "h1");
  await shot(page, "state-champion");
});

test("a live update doesn't make the moving matches jump", async ({ page }) => {
  await resetDb();
  const admin = await createUser("admin");
  const squads = await createSquads();
  await playMatch(2, "finished", admin, { home: 2, away: 1 });
  await playMatch(1, "first_half", admin);
  await settle(page);
  await page.goto("/", FIRST_VISIT);
  await page.getByTestId("parade").scrollIntoViewIfNeeded();
  // It starts at the live match.
  await expect(matchCard(page, /^Match 1, .* live, 0–0$/)).toBeInViewport({ ratio: 0.7 });
  await page.mouse.move(5, 5);

  await expect.poll(() => movedIn(page, 200), SOON).toBeGreaterThan(5);

  // Where the live match's card is on the screen, in every frame.
  await track(page).evaluate((el) => {
    const card = el.querySelector("a:not([aria-hidden])")!;
    const w = window as unknown as { path: { x: number; t: number }[]; track: Element };
    w.path = [];
    w.track = el;
    const sample = () => {
      w.path.push({ x: -card.getBoundingClientRect().left, t: Number(document.timeline.currentTime) });
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  await sql("select public.record_event(gen_random_uuid(), 1::smallint, 4::smallint, 'goal', $1, null, 1::smallint, 1000, now(), $2)", [squads[4].playerIds[3], admin.id]);
  await expect(matchCard(page, /^Match 1, .* live, 1–0$/)).toBeAttached(SOON);
  // The final whistle changes everything above the row as well.
  for (const fn of ["end_first_half", "start_second_half", "end_second_half"]) await step(fn, 1, admin);
  await expect(matchCard(page, /^Match 1, .*, 1–0$/)).toBeAttached(SOON);
  await expect(page.getByRole("heading", { level: 1, name: "Full time" })).toBeAttached(SOON);
  await page.waitForTimeout(1000);

  const { card } = await where(page);
  const { path, same } = await page.evaluate(() => {
    const w = window as unknown as { path: { x: number; t: number }[]; track: Element };
    return { path: w.path, same: w.track === document.querySelector("[data-testid=parade] > div") };
  });
  expect(same).toBe(true);
  const first = path[0]!;
  const last = path.at(-1)!;
  expect(last.t - first.t).toBeGreaterThan(1500);
  // One card every 7 seconds, in every frame.
  const off = path.map((p) => Math.abs(p.x - first.x - ((p.t - first.t) / 7000) * card));
  console.log(`${path.length} frames over ${Math.round(last.t - first.t)} ms, at most ${Math.max(...off).toFixed(2)} px from a steady pace`);
  expect(Math.max(...off)).toBeLessThan(2);
});

test("the matches wait for a mouse, the keyboard, a finger and the Pause button, and never end", async ({ page }) => {
  await resetDb();
  await settle(page);
  await page.goto("/", FIRST_VISIT);
  const row = page.getByTestId("parade");
  const phone = test.info().project.name === "phone";
  await row.scrollIntoViewIfNeeded();
  await expect.poll(() => movedIn(page, 300), SOON).toBeGreaterThan(5);

  // Copies are for the eye only.
  await expect(row.getByRole("link")).toHaveCount(13);
  expect(await row.locator("a").count()).toBeGreaterThan(13);
  expect(await row.locator("a[aria-hidden]:not([tabindex='-1'])").count()).toBe(0);

  await page.getByRole("button", { name: "Pause the moving matches" }).click();
  await page.mouse.move(5, 5);
  expect(await movedIn(page, 400)).toBe(0);
  await page.getByRole("button", { name: "Play the moving matches" }).click();
  await page.mouse.move(5, 5);
  expect(await movedIn(page, 400)).toBeGreaterThan(5);

  const box = (await row.boundingBox())!;
  const y = box.y + box.height / 2;
  if (phone) {
    // Mouse events would count as hovering, so a finger is sent as it really arrives.
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", x: number) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
    const before = await where(page);
    await touch("touchStart", 300);
    for (let x = 280; x >= 100; x -= 20) await touch("touchMove", x);
    const held = await where(page);
    expect(held.x - before.x).toBeGreaterThan(140);
    expect(await movedIn(page, 300)).toBe(0);
    await touch("touchEnd", 100);
    expect(await movedIn(page, 400)).toBeGreaterThan(5);
  } else {
    await page.mouse.move(600, y);
    expect(await movedIn(page, 400)).toBe(0);
    const before = await where(page);
    await page.mouse.down();
    await page.mouse.move(400, y, { steps: 5 });
    await page.mouse.up();
    expect((await where(page)).x - before.x).toBeCloseTo(200, 0);
    await page.mouse.move(5, 5);
    expect(await movedIn(page, 400)).toBeGreaterThan(5);

    // By keyboard: the match with the focus comes to the front and waits.
    await page.getByRole("link", { name: "Full day" }).focus();
    for (let i = 0; i < 6; i++) await page.keyboard.press("Tab");
    await expect(matchCard(page, /^Match 6,/)).toBeFocused();
    await expect(matchCard(page, /^Match 6,/)).toBeInViewport({ ratio: 1 });
    expect(await movedIn(page, 400)).toBe(0);
    await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  }
  await expect(page).toHaveURL(/:\d+\/$/); // no swipe opened a match

  // Over the join: the row looks the same just before the end as just after starting again.
  const seams = await track(page).evaluate((el) => {
    const run = el.getAnimations()[0]!;
    const total = Number(run.effect!.getComputedTiming().duration);
    const look = (at: number) => {
      run.currentTime = at;
      return [...el.children].map((c) => ({ name: c.textContent, left: Math.round(c.getBoundingClientRect().left) }))
        .filter((c) => c.left > -500 && c.left < innerWidth);
    };
    return [look(total - 0.01), look(0)];
  });
  expect(seams[0]).toEqual(seams[1]);
  expect(seams[0]![0]!.left).toBeLessThanOrEqual(0);
});

test("the film loads when nearly in view, plays silently, and a tap adds sound", async ({ page }) => {
  await resetDb();
  const asked: string[] = [];
  page.on("request", (r) => { if (r.url().endsWith(".mp4")) asked.push(r.url()); });
  await page.goto("/", FIRST_VISIT);
  await expect(page.getByTestId("film").getByRole("img")).toBeAttached();
  await page.waitForTimeout(1500);
  expect(asked).toEqual([]);

  const film = page.getByTestId("film");
  const video = film.locator("video");
  const state = () => video.evaluate((v: HTMLVideoElement) => ({ paused: v.paused, muted: v.muted }));
  await film.scrollIntoViewIfNeeded();
  await film.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await expect.poll(state, SOON).toEqual({ paused: false, muted: true });
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime), SOON).toBeGreaterThan(0.2);
  const box = (await film.boundingBox())!;
  // Edge to edge, and no taller than the window.
  expect(box.x).toBeLessThanOrEqual(0);
  expect(box.width).toBeGreaterThanOrEqual(await page.evaluate(() => document.documentElement.clientWidth));
  expect(box.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  await shot(page, "film");

  await film.getByRole("button", { name: "Turn sound on" }).click();
  expect(await state()).toEqual({ paused: false, muted: false });
  await page.evaluate(() => scrollTo(0, 0));
  await expect.poll(async () => (await state()).paused, SOON).toBe(true);
  await film.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await expect.poll(state, SOON).toEqual({ paused: false, muted: false });
  await film.getByRole("button", { name: "Turn sound off" }).click();
  await film.getByRole("button", { name: "Pause film" }).click();
  await expect.poll(state, SOON).toEqual({ paused: true, muted: true });
});

test("home shows four trophies and the gallery, without hidden posters", async ({ page }) => {
  await resetDb();
  await sql("update public.teams set poster_hidden = (id = 2)");
  try {
    await settle(page);
    await page.goto("/", FIRST_VISIT);
    const trophies = page.getByRole("region", { name: "What they're playing for" });
    await expect(trophies.getByRole("article")).toHaveCount(4);
    await expect(trophies.getByRole("link", { name: "All awards" })).toHaveAttribute("href", "/awards");
    const gallery = page.getByRole("region", { name: "Gallery" });
    await expect(gallery.getByRole("img")).toHaveCount(4);
    await expect(gallery.getByRole("img", { name: "Khela Hobe Syndicate poster" })).toHaveCount(0);
    expect(await page.content()).not.toContain("khela-hobe.webp");
    // Hidden while the page is open.
    await sql("update public.teams set poster_hidden = true where id = 5");
    await expect(gallery.getByRole("img", { name: "Gooners FC poster" })).toHaveCount(0, SOON);
    await expect(gallery.getByRole("img")).toHaveCount(4);
  } finally {
    await sql("update public.teams set poster_hidden = false");
  }
});

test.describe("with reduced motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("the matches are a plain row to swipe and the film waits for a tap", async ({ page }) => {
    await resetDb();
    const asked: string[] = [];
    page.on("request", (r) => { if (r.url().endsWith(".mp4")) asked.push(r.url()); });
    await page.goto("/", FIRST_VISIT);
    const row = page.getByTestId("parade");
    await row.scrollIntoViewIfNeeded();
    await expect(row.locator("a")).toHaveCount(13);
    await expect(page.getByRole("button", { name: /moving matches/ })).toHaveCount(0);
    expect(await track(page).evaluate((el) => el.getAnimations().length)).toBe(0);
    expect(await row.evaluate((el) => { el.scrollLeft = 300; return el.scrollLeft; })).toBe(300);

    const film = page.getByTestId("film");
    await film.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await page.waitForTimeout(1000);
    expect(asked).toEqual([]);
    await film.getByRole("button", { name: "Play film" }).click();
    await expect.poll(() => film.locator("video").evaluate((v: HTMLVideoElement) => !v.paused && v.muted), SOON).toBe(true);
  });
});
