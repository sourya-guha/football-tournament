import { expect, test, type Page } from "@playwright/test";
import { generateCode, sealGamble } from "@/lib/gamble/crypto";
import type { AppUser } from "@/lib/server/roles";
import { resetDb, sql } from "../helpers/db";
import { addEvents, createSquads, createUser, playMatch } from "../helpers/factories";

test.describe.configure({ timeout: 180_000 });

const FIRST_VISIT = { timeout: 20_000 }; // the first visit compiles the page
/** How soon viewers must see a change (SPEC.md section 10). */
const SOON = { timeout: 10_000 };

const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-${test.info().project.name}.png`, fullPage: true });
};
/** Catches a page that quietly reloaded itself. */
const mark = (page: Page) => page.evaluate(() => void ((window as unknown as { kept: boolean }).kept = true));
const kept = (page: Page) => page.evaluate(() => (window as unknown as { kept?: boolean }).kept === true);
const step = (fn: string, matchId: number, organizer: AppUser) =>
  sql(`select public.${fn}($1, (select version from public.matches where id = $1), $2)`, [matchId, organizer.id]);

const ROUTES: [path: string, heading: string | RegExp][] = [
  ["/", /Boots & Brotherhood Cup|Inter Mommy v Gooners FC/],
  ["/table", "Table"], ["/matches", "Matches"], ["/matches/1", "Inter Mommy v Gooners FC"], ["/matches/13", /Winner of Qualifier 1 v/],
  ["/teams", "Teams"], ["/teams/4", "Inter Mommy"], ["/leaders", "Leaders"],
];

async function visit(page: Page, path: string, heading: string | RegExp) {
  const res = await page.goto(path, FIRST_VISIT);
  expect(res?.status(), path).toBe(200);
  await expect(page.getByRole("heading", { level: 1, name: heading }), path).toBeAttached(FIRST_VISIT);
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(extra, `${path} scrolls sideways`).toBeLessThanOrEqual(0);
}

test("every page loads before anything has happened", async ({ page }) => {
  await resetDb();
  if (test.info().project.name === "phone") await page.setViewportSize({ width: 360, height: 640 });
  for (const [path, heading] of ROUTES) await visit(page, path, heading);
  await expect(page.getByText("No leaders yet")).toBeVisible();
  await page.goto("/teams/4");
  await expect(page.getByText("No players yet")).toBeVisible();
});

test("every page loads mid-tournament and none gives away a sealed gamble or an account", async ({ page }) => {
  await resetDb();
  const [organizer, captain] = await Promise.all([createUser("organizer"), createUser("captain", 4)]);
  const squads = await createSquads();
  await playMatch(2, "finished", organizer, { home: 2, away: 1 });
  const sealed = await sealGamble({ matchId: 1, teamId: 4, pick: "win", code: generateCode() });
  await sql(
    "insert into public.gambles (match_id, team_id, ciphertext, salt, iv, commitment) values (1, 4, $1, $2, $3, $4)",
    [sealed.ciphertext, sealed.salt, sealed.iv, sealed.commitment],
  );
  await playMatch(1, "first_half", organizer, { home: 1 });
  const scorer = squads[4].playerIds[3];
  await sql("update public.match_events set player_id = $1 where match_id = 1", [scorer]);

  if (test.info().project.name === "phone") await page.setViewportSize({ width: 360, height: 640 });
  await page.waitForTimeout(1100); // the server may reuse data for a second
  for (const [path, heading] of [...ROUTES, [`/players/${scorer}`, "Player 4-4"] as const]) {
    await visit(page, path, heading);
    const html = await page.content();
    for (const secret of [organizer.email, organizer.id, captain.email, captain.id, sealed.ciphertext, sealed.commitment]) {
      expect(html.includes(secret), `${path} holds private data`).toBe(false);
    }
    if (path === "/teams/4" || path === "/matches/1") await expect(page.locator("main")).not.toContainText(/gambl|sealed/i);
    await shot(page, path === "/" ? "home" : path.slice(1).replaceAll("/", "-").slice(0, 12));
  }

  // From the score to the scorer, their team and the leaders.
  await page.goto("/");
  await page.getByRole("list", { name: "Scorers for Inter Mommy" }).getByRole("link", { name: "Player 4-4" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Player 4-4" })).toBeVisible(FIRST_VISIT);
  await page.getByRole("link", { name: "Inter Mommy", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Inter Mommy" })).toBeVisible(FIRST_VISIT);
  await page.goto("/table");
  await page.getByRole("link", { name: "Top scorers, assists and saves" }).click();
  await expect(page.getByRole("link", { name: /Player 4-4/ })).toBeVisible(FIRST_VISIT);
});

test("a goal and the final whistle reach open pages without reloading", async ({ page, context }) => {
  await resetDb();
  const organizer = await createUser("organizer");
  await createSquads([4, 5]);
  await playMatch(1, "first_half", organizer);
  await page.waitForTimeout(1100);

  const [match, table] = [await context.newPage(), await context.newPage()];
  await match.goto("/matches/1?tab=events", FIRST_VISIT);
  await table.goto("/table", FIRST_VISIT);
  await page.goto("/", FIRST_VISIT);
  await expect(page.getByTestId("match-clock")).toBeVisible();
  await expect(page.getByText("Inter Mommy 0, Gooners FC 0").first()).toBeAttached();
  for (const p of [page, match, table]) await mark(p);

  await addEvents(1, 4, "goal", 1, organizer);
  await Promise.all([page, match].map((p) => expect(p.getByText("Inter Mommy 1, Gooners FC 0").first()).toBeAttached(SOON)));
  await expect(match.getByRole("tabpanel", { name: "Events" })).toContainText("Goal");
  const leader = table.locator("tr[data-team-id='4'] td");
  await expect(leader.last()).toHaveText("0");

  for (const fn of ["end_first_half", "start_second_half", "end_second_half"]) await step(fn, 1, organizer);
  await Promise.all([
    expect(leader.last()).toHaveText("4", SOON),
    expect(page.getByRole("heading", { level: 1, name: "Full time" })).toBeVisible(SOON),
    expect(match.getByText("Match 1, full time")).toBeVisible(SOON),
  ]);
  for (const p of [page, match, table]) expect(await kept(p)).toBe(true);
});

test("unknown pages say so, with status 404", async ({ page }) => {
  const paths = ["/matches/14", "/matches/01", "/matches/abc", "/teams/7", "/teams/x", "/players/nobody", "/players/00000000-0000-4000-8000-000000000000", "/nothing-here"];
  for (const path of paths) {
    const res = await page.goto(path, FIRST_VISIT);
    expect(res?.status(), path).toBe(404);
    await expect(page.getByRole("heading", { name: "That one went wide" }), path).toBeVisible();
  }
  await expect(page).toHaveTitle("Page not found | Boots & Brotherhood Cup");
  await shot(page, "not-found");
  await page.getByRole("link", { name: "See the live score" }).click();
  await expect(page).toHaveURL(/:\d+\/$/, FIRST_VISIT);
});

test("says how old the score is when the connection drops, and recovers", async ({ page, context }) => {
  await resetDb();
  const organizer = await createUser("organizer");
  await createSquads([4, 5]);
  await playMatch(1, "first_half", organizer, { home: 1 });
  await page.waitForTimeout(1100);
  await page.goto("/", FIRST_VISIT);
  await expect(page.getByTestId("match-clock")).toBeVisible();

  await context.setOffline(true);
  const notice = page.getByText(/Can't reach the server\. Showing the score from .* ago\./);
  await expect(notice).toBeVisible({ timeout: 40_000 });
  await expect(page.getByText("Inter Mommy 1, Gooners FC 0").first()).toBeAttached();
  await shot(page, "offline");
  await context.setOffline(false);
  await expect(notice).toBeHidden({ timeout: 35_000 });
});
