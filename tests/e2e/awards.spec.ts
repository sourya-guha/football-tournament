import AxeBuilder from "@axe-core/playwright";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import type { AppUser } from "@/lib/server/roles";
import { addSession } from "../helpers/browser-session";
import { resetDb, sql } from "../helpers/db";
import { createSquads, createUser, playMatch, type Squads } from "../helpers/factories";

let admin: AppUser, squads: Squads;

const shot = async (page: Page, name: string) => {
  if (!process.env.SHOTS) return;
  await page.waitForTimeout(1500); // moments over
  await page.screenshot({ path: path.join(process.env.SHOTS, `${name}-${test.info().project.name}.png`), fullPage: true });
};
const award = (page: Page, kind: string) => page.getByTestId(`award-${kind}`);
/** What the server sends for the page, with the data for the browser inside it. */
const source = async (page: Page) => (await page.request.get("/awards")).text();
/** Makes an open page look for news now rather than within 20 seconds. */
const look = (page: Page) => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));

test.beforeEach(async () => {
  await resetDb();
  admin = await createUser("admin");
  squads = await createSquads();
  await sql("update public.players set name = 'Secret Winner' where id = $1", [squads[4].playerIds[3]]);
});

test("an admin chooses, announces, corrects and withdraws, and viewers see only what is announced", async ({ browser, context, baseURL }, info) => {
  test.setTimeout(120_000);
  const visitor = await (await browser.newContext({ ...info.project.use, baseURL })).newPage();
  await visitor.goto("/awards");
  await expect(visitor.getByRole("heading", { level: 1, name: "Awards" })).toBeVisible();
  await expect(visitor.getByText("To be announced")).toHaveCount(20); // 7 trophies and 13 matches
  await expect(visitor.getByText("An initiative of MB22 Batch, RKMV").first()).toBeVisible();
  await expect(visitor.getByRole("button", { name: /Choose|Change/ })).toHaveCount(0);
  await shot(visitor, "awards-empty");

  await addSession(context, admin, baseURL!);
  const page = await context.newPage();
  await page.goto("/awards");
  const dialog = page.getByRole("dialog");
  await award(page, "golden-boot").getByRole("button", { name: "Choose Golden Boot" }).click();
  await expect(dialog).toContainText("Nobody chosen yet.");
  await expect(dialog.getByRole("checkbox", { checked: true })).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Announce", exact: true })).toBeDisabled();
  await dialog.getByLabel("Find a player").fill("secret");
  await dialog.getByRole("checkbox", { name: /Secret Winner/ }).check();
  await dialog.getByLabel("Line under the name").fill("6 goals");
  await shot(page, "awards-choose");
  await dialog.getByRole("button", { name: "Save, announce later" }).click();
  await expect(award(page, "golden-boot")).toContainText("Not announced: Secret Winner");

  // Nothing about it reaches a viewer: not on the page, in the page's own data, or in the updates.
  for (const text of [await source(visitor), await (await visitor.request.get("/awards/latest")).text()]) {
    expect(text).toContain("Qualifier 1"); // really the awards
    for (const secret of ["Secret Winner", squads[4].playerIds[3], "6 goals"]) expect(text).not.toContain(secret);
  }

  await award(page, "golden-boot").getByRole("button", { name: "Change Golden Boot" }).click();
  await dialog.getByRole("button", { name: "Announce Secret Winner" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(award(page, "golden-boot").getByText("Not announced")).toHaveCount(0);
  await expect(award(page, "golden-boot")).toContainText("Secret Winner");
  // It arrives on the open page by itself, and plays there.
  await look(visitor);
  await expect(award(visitor, "golden-boot")).toContainText("Secret Winner");
  await expect(award(visitor, "golden-boot")).toContainText("6 goals");
  await expect(award(visitor, "golden-boot").locator("[data-fresh]")).toHaveCount(1);
  await expect(visitor.getByRole("status").filter({ hasText: "Golden Boot: Secret Winner." })).toBeAttached();
  await visitor.reload();
  await expect(award(visitor, "golden-boot")).toContainText("Secret Winner");
  await visitor.waitForLoadState("networkidle");
  await expect(visitor.locator("[data-fresh]")).toHaveCount(0); // old news

  await award(page, "golden-boot").getByRole("button", { name: "Change Golden Boot" }).click();
  await dialog.getByRole("checkbox", { name: /Secret Winner/ }).uncheck();
  await dialog.getByLabel("Find a player").fill("Player 5-2");
  await dialog.getByRole("checkbox", { name: /Player 5-2/ }).check();
  await dialog.getByRole("button", { name: "Save correction" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(award(page, "golden-boot")).toContainText("Player 5-2");
  await look(visitor);
  await expect(award(visitor, "golden-boot")).toContainText("Player 5-2");

  await award(page, "golden-boot").getByRole("button", { name: "Change Golden Boot" }).click();
  await dialog.getByRole("button", { name: "Withdraw" }).click();
  await dialog.getByRole("button", { name: "Withdraw for everyone" }).click();
  await expect(award(page, "golden-boot")).toContainText("Not announced: Player 5-2");
  await look(visitor);
  await expect(award(visitor, "golden-boot")).toContainText("To be announced");
  expect(await source(visitor)).not.toContain("Player 5-2");

  const actions = await sql<{ action: string; actor: string }>("select action, actor from public.audit_log where action like '%_award' order by id");
  expect(actions).toEqual(["choose_award", "announce_award", "correct_award", "withdraw_award"].map((action) => ({ action, actor: admin.id })));
});

test("two players share the Golden Boot, and both names show everywhere", async ({ browser, context, baseURL }, info) => {
  await addSession(context, admin, baseURL!);
  const page = await context.newPage();
  await page.goto("/awards");
  await award(page, "golden-boot").getByRole("button", { name: "Choose Golden Boot" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("checkbox", { name: /Secret Winner/ }).check();
  await dialog.getByRole("checkbox", { name: /Player 5-2/ }).check();
  await expect(dialog).toContainText("Secret Winner and Player 5-2 share it.");
  await expect(dialog.getByRole("checkbox", { name: /Player 5-3/ })).toBeDisabled();
  await dialog.getByLabel("Line under the name").fill("6 goals each");
  await shot(page, "awards-share");
  await dialog.getByRole("button", { name: "Announce Secret Winner and Player 5-2" }).click();
  await expect(dialog).toHaveCount(0);

  const visitor = await (await browser.newContext({ ...info.project.use, baseURL })).newPage();
  for (const path of ["/awards", "/awards/golden-boot", "/"]) {
    await visitor.goto(path);
    const place = path === "/awards/golden-boot" ? visitor.getByRole("main") : award(visitor, "golden-boot");
    for (const text of ["Secret Winner", "Inter Mommy", "Player 5-2", "Gooners FC", "6 goals each"]) await expect(place).toContainText(text);
    expect(await visitor.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await shot(visitor, `awards-shared-${path.replaceAll("/", "") || "home"}`);
  }

  // The other awards still go to one player.
  await award(page, "mvp").getByRole("button", { name: "Choose MVP" }).click();
  await expect(dialog.getByRole("checkbox")).toHaveCount(0);
});

test("a captain gets no controls and no private choices", async ({ context, baseURL }) => {
  await sql("select public.save_award('mvp', null, null, $1, null, false, null, $2)", [squads[4].playerIds[3], admin.id]);
  await addSession(context, await createUser("captain", 4), baseURL!);
  const page = await context.newPage();
  await page.goto("/awards");
  await expect(award(page, "mvp")).toContainText("To be announced");
  await expect(page.getByRole("button", { name: /Choose|Change/ })).toHaveCount(0);
  expect(await (await page.request.get("/awards")).text()).not.toContain("Secret Winner");
});

test("Man of the Match is offered in the console after full time, and can wait", async ({ browser, context, baseURL }, info) => {
  await playMatch(1, "second_half", admin, { home: 2, away: 1 });
  await addSession(context, admin, baseURL!);
  const page = await context.newPage();
  await page.goto("/console/1");
  const choose = page.getByRole("button", { name: "Choose Man of the Match" });
  await expect(page.getByTestId("connection")).toHaveText("Synced", { timeout: 15_000 });
  await expect(choose).toHaveCount(0);
  await page.getByRole("button", { name: "Full time" }).click({ delay: 1200 });
  await expect(page.getByTestId("outcome")).toHaveText("Inter Mommy win");
  await expect(page.getByTestId("connection")).toHaveText("Synced", { timeout: 15_000 });
  await expect(page.getByRole("link", { name: "Go to the next match" })).toBeVisible();

  await choose.click();
  const dialog = page.getByRole("dialog", { name: "Man of the Match, Match 1" });
  await expect(dialog.getByRole("radio")).toHaveCount(16); // the two squads only
  await dialog.getByRole("button", { name: "Close" }).click(); // later
  await expect(page.getByTestId("outcome")).toBeVisible();
  await choose.click();
  await dialog.getByRole("radio", { name: /Secret Winner/ }).check();
  await shot(page, "awards-console");
  await dialog.getByRole("button", { name: "Announce Secret Winner" }).click();
  await expect(page.getByText("Announced. Man of the Match, Match 1: Secret Winner.")).toBeVisible();
  await expect(page.getByTestId("outcome")).toHaveText("Inter Mommy win");

  const visitor = await (await browser.newContext({ ...info.project.use, baseURL })).newPage();
  await visitor.goto("/awards");
  await expect(visitor.getByTestId("motm-1")).toContainText("Secret Winner");
  await expect(visitor.getByTestId("motm-1")).toContainText("2–1");
  await expect(visitor.getByTestId("motm-2")).toContainText("To be announced");
  await sql("select public.save_award('winner', null, 4::smallint, null, 'Won the Final 2–1', true, null, $1)", [admin.id]);
  await sql("select public.save_award('mvp', null, null, $1, null, true, null, $2)", [squads[4].playerIds[3], admin.id]);
  await visitor.reload();
  await expect(award(visitor, "winner")).toContainText("Won the Final 2–1");
  await shot(visitor, "awards-given");
  await page.goto("/awards");
  await expect(page.getByTestId("motm-1").getByRole("button", { name: "Change Man of the Match, Match 1" })).toBeVisible();
  await expect(page.getByTestId("motm-2").getByRole("button")).toHaveCount(0); // not played yet
  await shot(page, "awards-admin");
});

test("the admin controls and the list of players meet WCAG AA and fit a small phone", async ({ context, baseURL }, info) => {
  await playMatch(1, "finished", admin, { home: 1 });
  await sql("select public.save_award('mvp', null, null, $1, null, false, null, $2)", [squads[4].playerIds[3], admin.id]);
  await addSession(context, admin, baseURL!);
  const page = await context.newPage();
  if (info.project.name === "phone") await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/awards");
  await expect(award(page, "mvp")).toContainText("Not announced: Secret Winner");
  const check = async () => {
    await page.waitForTimeout(1300);
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).exclude("nextjs-portal").analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  };
  await check();
  const choose = page.getByRole("button", { name: "Change MVP" });
  await choose.click();
  await expect(page.getByRole("dialog").getByRole("radio", { checked: true })).toHaveCount(1);
  await check();
  await page.keyboard.press("Escape");
  await expect(choose).toBeFocused();
});
