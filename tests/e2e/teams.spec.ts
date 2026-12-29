import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { addSession } from "../helpers/browser-session";
import { resetDb, sql } from "../helpers/db";
import { createSquads, createUser, playMatch } from "../helpers/factories";

const FIRST_VISIT = { timeout: 30_000 };
test.describe.configure({ timeout: 120_000 });

const shot = async (page: Page, name: string, fullPage = true) => {
  if (!process.env.SHOTS) return;
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: `${process.env.SHOTS}/${name}-${test.info().project.name}.png`, fullPage });
};
/** What the server sends, with the data for the browser inside it. */
const source = async (page: Page, path: string) => (await page.request.get(path)).text();
const accessible = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).exclude("nextjs-portal").analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
};

test("six cards lead to the whole poster, the squad, results and form", async ({ page }) => {
  await resetDb();
  const admin = await createUser("admin");
  await createSquads();
  await playMatch(1, "finished", admin, { home: 1, away: 2 });
  await page.waitForTimeout(1100); // the server may reuse data for a second
  await page.goto("/teams", FIRST_VISIT);
  const cards = page.locator("main ul").first().getByRole("link");
  await expect(cards).toHaveCount(6);
  const gooners = cards.filter({ hasText: "Gooners FC" });
  await expect(gooners).toContainText("Group B, captain Mehraj");
  await shot(page, "teams");
  if (test.info().project.name === "laptop") {
    const top = async () => (await gooners.locator("img").boundingBox())!.y - (await gooners.boundingBox())!.y;
    await gooners.scrollIntoViewIfNeeded();
    const before = await top();
    await gooners.hover();
    await expect.poll(top).toBeLessThan(before - 50);
    await shot(page, "teams-hover", false);
  }
  await gooners.click();
  await expect(page.getByRole("heading", { level: 1, name: "Gooners FC" })).toBeVisible(FIRST_VISIT);
  const poster = page.getByRole("img", { name: "Gooners FC team poster" });
  await expect(poster).toBeVisible();
  const box = (await poster.boundingBox())!;
  expect(box.width / box.height).toBeCloseTo(768 / 1280, 2); // never cropped
  await expect(page.getByRole("link", { name: "Player 5-1 Goalkeeper" })).toBeVisible();
  await expect(page.getByRole("link", { name: /v Inter Mommy/ })).toContainText("2–1");
  await expect(page.getByTestId("poster-switch")).toHaveCount(0);
  await shot(page, "team");
});

test("an admin hides a poster from everyone and brings it back", async ({ browser, context, baseURL }, info) => {
  await resetDb();
  const admin = await createUser("admin");
  await createSquads([5]);
  await addSession(context, admin, baseURL!);
  const page = await context.newPage();
  const visitor = await (await browser.newContext({ ...info.project.use, baseURL })).newPage();
  if (info.project.name === "phone") await page.setViewportSize({ width: 360, height: 740 });
  const poster = page.getByRole("img", { name: "Gooners FC team poster" });
  await page.goto("/teams/5", FIRST_VISIT);
  await expect(poster).toBeVisible();
  await page.getByRole("button", { name: "Hide poster" }).click();
  await expect(page.getByText("Gooners FC's poster is hidden from everyone")).toBeVisible();
  await expect(poster).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Show poster" })).toBeVisible();
  await accessible(page);
  await shot(page, "team-hidden-admin");

  // Not on either page, for a visitor or for the admin, nor in the data sent with it.
  await page.waitForTimeout(1100); // the server may reuse data for a second
  for (const who of [visitor, page]) {
    for (const path of ["/teams", "/teams/5"]) {
      const html = await source(who, path);
      expect(html).toContain("Gooners FC");
      expect(html, path).not.toContain("gooners.webp");
    }
  }
  expect(await source(visitor, "/teams")).toContain("inter-mommy.webp");
  await visitor.goto("/teams");
  await expect(visitor.locator("main ul").first().getByRole("link")).toHaveCount(6);
  await shot(visitor, "teams-hidden");
  await visitor.goto("/teams/5");
  await expect(visitor.getByRole("heading", { level: 1, name: "Gooners FC" })).toBeVisible();
  await expect(visitor.getByText(/hidden/i)).toHaveCount(0);
  await expect(visitor.getByRole("button", { name: /poster/ })).toHaveCount(0);
  await shot(visitor, "team-hidden");

  await page.getByRole("button", { name: "Show poster" }).click();
  await expect(poster).toBeVisible();
  await accessible(page);
  const actions = await sql("select actor, action, target from public.audit_log order by id");
  expect(actions).toEqual(["hide_poster", "show_poster"].map((action) => ({ actor: admin.id, action, target: "team:5" })));
});

test("a captain gets no poster switch", async ({ context, baseURL }) => {
  await resetDb();
  await addSession(context, await createUser("captain", 5), baseURL!);
  const page = await context.newPage();
  await page.goto("/teams/5", FIRST_VISIT);
  await expect(page.getByRole("img", { name: "Gooners FC team poster" })).toBeVisible();
  await expect(page.getByTestId("poster-switch")).toHaveCount(0);
});

test("the rules open one by one, and the menu link goes straight to them", async ({ page }) => {
  await page.goto("/leaders", FIRST_VISIT);
  const heading = page.getByRole("heading", { name: "Rules of the cup" });
  /** Just below the header, not hidden behind it. */
  const atTop = async () => {
    await expect(heading).toBeInViewport();
    await expect.poll(async () => (await heading.boundingBox())!.y).toBeLessThan(260);
    expect((await heading.boundingBox())!.y).toBeGreaterThan(59);
  };
  if (test.info().project.name === "phone") {
    await page.getByRole("button", { name: "More" }).click();
    await page.getByRole("dialog", { name: "More" }).getByRole("link", { name: "Rules" }).click();
    await expect(page).toHaveURL(/\/teams#rules$/, FIRST_VISIT);
    await atTop();
    // And again from the page itself.
    await page.evaluate(() => scrollTo(0, 0));
    await page.getByRole("button", { name: "More" }).click();
    await page.getByRole("dialog", { name: "More" }).getByRole("link", { name: "Rules" }).click();
    await atTop();
  } else {
    await page.goto("/teams#rules");
    await atTop();
  }
  await expect(page.getByText("Group matches: 13 minutes, a 2 minute break, 13 minutes.")).toBeVisible();
  const drawn = page.getByText(/The match is drawn: −1 point/);
  await expect(drawn).toBeHidden();
  await page.locator("summary", { hasText: "The captain's gamble" }).click();
  await expect(drawn).toBeVisible();
  await page.evaluate(() => document.querySelectorAll("details").forEach((d) => { d.open = true; }));
  await accessible(page);
  await shot(page, "rules");
});

test("Teams loads once with small posters, and again when something changes", async ({ page }) => {
  await resetDb();
  await createSquads();
  await page.waitForTimeout(1500);
  const again: string[] = [], posters: string[] = [];
  page.on("request", (r) => {
    const { pathname } = new URL(r.url());
    if (pathname === "/teams" && r.headers()["rsc"] && !r.headers()["next-router-prefetch"]) again.push(pathname);
    if (pathname.startsWith("/posters/")) posters.push(pathname);
  });
  const heard = page.waitForRequest(/\/api\/live\/stream/, FIRST_VISIT);
  await page.goto("/teams", FIRST_VISIT);
  await heard;
  await page.waitForTimeout(6000);
  expect(again).toEqual([]);
  await expect.poll(() => posters.length).toBeGreaterThan(0);
  expect(posters.filter((p) => !p.startsWith("/posters/cards/"))).toEqual([]);
  await sql("update public.teams set poster_hidden = true where id = 1");
  try {
    await expect(page.locator("main img[src*='np-oh-yeah']")).toHaveCount(0, FIRST_VISIT);
    expect(again.length).toBeGreaterThan(0);
  } finally {
    await sql("update public.teams set poster_hidden = false where id = 1");
  }
});

test("phones keep the site's pictures for a day, but not its pages", async ({ request }) => {
  for (const path of ["/posters/cards/gooners.webp", "/posters/gooners.webp", "/gallery/gooners.webp", "/scene/turf.webp", "/trophies/winner.webp", "/brand/crest.webp"]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    expect(response.headers()["cache-control"], path).toBe("public, max-age=86400");
  }
  for (const path of ["/gallery", "/gallery/latest", "/trophies/none"]) expect((await request.get(path)).headers()["cache-control"] ?? "", path).not.toContain("86400");
});
