import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import type { AppUser } from "@/lib/server/roles";
import { addSession } from "../helpers/browser-session";
import { resetDb, sql } from "../helpers/db";
import { createLineups, createSquads, createUser, playMatch } from "../helpers/factories";

test.describe.configure({ timeout: 240_000 });

/** WCAG 2.2 A and AA, plus nothing wider than the screen. */
async function problems(page: Page, path: string): Promise<string[]> {
  await page.goto(path, { timeout: 30_000 });
  await expect(page.locator("main, [role=main]").first()).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(400); // entrance motion
  // The match list slides names in on scroll. The ones still waiting are cut off, but would be measured against what is beside the list.
  await page.addStyleTag({ content: "[data-fixture-side] { animation: none !important; }" });
  // An error page would pass every check below.
  await expect(page.getByText("This page didn't load")).toHaveCount(0);
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).exclude("nextjs-portal").analyze();
  const found = violations.map((v) => `${path}: ${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (extra > 0) found.push(`${path}: scrolls sideways by ${extra}px`);
  return found;
}

test("every page meets WCAG AA for every role", async ({ browser, baseURL }, info) => {
  await resetDb();
  const [admin, captain] = await Promise.all([createUser("admin"), createUser("captain", 4)]);
  const squads = await createSquads();
  await playMatch(2, "finished", admin, { home: 2, away: 1 });
  await playMatch(1, "first_half", admin, { home: 1 });
  await sql("update public.match_events set player_id = $1 where match_id = 1", [squads[4].playerIds[3]]);
  await createLineups(5);

  const visits: [AppUser | null, string[]][] = [
    [null, ["/", "/table", "/matches", "/matches/1", "/matches/1?tab=stats", "/matches/1?tab=events", "/matches/2?tab=lineups", "/matches/13",
      "/teams", "/teams/4", `/players/${squads[4].playerIds[3]}`, "/leaders", "/organizers", "/awards", "/gallery", "/login", "/nothing-here"]],
    [captain, ["/captain"]],
    [admin, ["/admin", "/admin/colours", "/admin/log", "/login", "/dashboard", "/console/knockouts"]],
    [admin, ["/console", "/console/1", "/console/3"]],
  ];
  const found: string[] = [];
  for (const [user, paths] of visits) {
    const context = await browser.newContext({ ...info.project.use, baseURL, ...(info.project.name === "phone" && { viewport: { width: 360, height: 740 } }) });
    if (user) await addSession(context, user, baseURL!);
    const page = await context.newPage();
    for (const path of paths) found.push(...(await problems(page, path)));
    await context.close();
  }
  expect(found).toEqual([]);
});
