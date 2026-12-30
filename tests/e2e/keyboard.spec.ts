import { expect, test, type Page } from "@playwright/test";
import type { AppUser } from "@/lib/server/roles";
import { addSession } from "../helpers/browser-session";
import { resetDb, sql } from "../helpers/db";
import { createLineups, createSquads, createUser, playMatch } from "../helpers/factories";

test.describe.configure({ timeout: 240_000 });

/** What is wrong with the focused element for someone who can't use a mouse. Null when focus has left the page. */
function focused() {
  const el = document.activeElement as HTMLElement | null;
  if (!el || el === document.body || el.tagName === "NEXTJS-PORTAL") return null;
  // A hidden checkbox, radio or file input shows its focus on the label around or beside it.
  const own = el.getBoundingClientRect();
  const label = (el as HTMLInputElement).labels?.[0];
  const shown = own.width < 4 || Number(getComputedStyle(el).opacity) === 0 ? (label ?? el.parentElement ?? el) : el;
  const r = shown.getBoundingClientRect();
  const wrong: string[] = [];
  const lit = [el, shown, ...shown.querySelectorAll("*")].some((n) => {
    const s = getComputedStyle(n);
    return (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) >= 2) || s.boxShadow !== "none";
  });
  if (!lit) wrong.push("shows no focus");
  // WCAG 2.4.11: the header and the phone bar may not cover all of it.
  const points = [0.1, 0.5, 0.9].flatMap((x) => [0.1, 0.5, 0.9].map((y) => [r.left + r.width * x, r.top + r.height * y] as const));
  const seen = points.some(([x, y]) => {
    const top = document.elementFromPoint(x, y);
    return top !== null && (shown.contains(top) || top.contains(shown));
  });
  if (!seen) wrong.push("is covered or off the screen");
  const all = [...document.querySelectorAll("*")];
  return { key: all.indexOf(el), name: `${el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? shown.textContent ?? "").trim().slice(0, 40)}"`, wrong };
}

async function walk(page: Page, path: string): Promise<string[]> {
  await page.goto(path, { timeout: 30_000 });
  await expect(page.locator("main, [role=main]").first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("This page didn't load")).toHaveCount(0);
  const found: string[] = [];
  const visited = new Set<number>();
  let last = -1;
  for (let i = 0; i < 200; i++) {
    await page.keyboard.press("Tab");
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => setTimeout(done, 60)))); // it appears and scrolls a moment later
    let now = await page.evaluate(focused);
    if (now?.wrong.length) { // the first page of a visit can be slower to draw: only what is still wrong counts
      await page.waitForTimeout(300);
      now = await page.evaluate(focused);
    }
    if (!now) break; // the end of the page
    if (now.key === last) {
      found.push(`${path}: focus is stuck on ${now.name}`);
      break;
    }
    if (visited.has(now.key)) break; // round again
    visited.add(now.key);
    last = now.key;
    found.push(...now.wrong.map((w) => `${path}: ${now.name} ${w}`));
  }
  if (visited.size < 3) found.push(`${path}: only ${visited.size} things can be reached`);
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (extra > 0) found.push(`${path}: scrolls sideways by ${extra}px`);
  return found;
}

test("every page works by keyboard, with reduced motion", async ({ browser, baseURL }, info) => {
  await resetDb();
  const [admin, captain] = await Promise.all([createUser("admin"), createUser("captain", 4)]);
  const squads = await createSquads();
  await playMatch(2, "finished", admin, { home: 2, away: 1 });
  await playMatch(1, "first_half", admin, { home: 1 });
  await sql("update public.match_events set player_id = $1 where match_id = 1", [squads[4].playerIds[3]]);
  await createLineups(5);

  const visits: [AppUser | null, string[]][] = [
    [null, ["/", "/table", "/matches", "/matches/1", "/matches/2?tab=lineups", "/matches/1?tab=players", "/teams", "/teams/4",
      `/players/${squads[4].playerIds[3]}`, "/leaders", "/organizers", "/awards", "/awards/winner", "/gallery", "/login"]],
    [captain, ["/captain"]],
    [admin, ["/admin", "/admin/colours", "/admin/log", "/dashboard", "/awards", "/gallery", "/console", "/console/1", "/console/5", "/console/knockouts"]],
  ];
  const found: string[] = [];
  for (const [user, paths] of visits) {
    const context = await browser.newContext({
      ...info.project.use, baseURL, reducedMotion: "reduce", ...(info.project.name === "phone" && { viewport: { width: 390, height: 844 } }),
    });
    if (user) await addSession(context, user, baseURL!);
    const page = await context.newPage();
    for (const path of paths) found.push(...(await walk(page, path)));
    await context.close();
  }
  expect(found).toEqual([]);
});
