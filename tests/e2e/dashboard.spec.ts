import { expect, test } from "@playwright/test";
import { addSession } from "../helpers/browser-session";
import { resetDb, sql } from "../helpers/db";
import { createSquads, createUser, placeGamble } from "../helpers/factories";

test("a visit is counted, and gambles show how they stand", async ({ browser, baseURL }, info) => {
  await resetDb();
  const [admin, captain] = await Promise.all([createUser("admin"), createUser("captain", 4, "Test Captain")]);
  await createSquads([4]);
  await placeGamble(3, 4, "win");
  const open = async (user?: typeof admin) => {
    const context = await browser.newContext({ ...info.project.use, baseURL });
    await context.addInitScript(() => localStorage.setItem("bbc-intro-seen", "1"));
    if (user) await addSession(context, user, baseURL!);
    return context.newPage();
  };

  const visitor = await open();
  // Its own reports only: another open tab on this computer is counted too.
  const sent: (string | null)[] = [];
  visitor.on("request", (r) => { if (r.url().endsWith("/api/visit")) sent.push((r.postDataJSON() as { path: string | null }).path); });
  for (const path of ["/", "/teams/4"]) {
    const counted = visitor.waitForResponse((r) => r.url().endsWith("/api/visit"), { timeout: 30_000 });
    await visitor.goto(path);
    expect((await counted).status()).toBe(204);
  }

  const page = await open(admin);
  await page.goto("/teams");
  if (info.project.name === "phone") await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("link", { name: "Dashboard" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Dashboard" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Visitors so far")).toBeVisible();
  await expect(page.getByText(/^Working, answered in/)).toBeVisible();
  await expect(page.getByText("None saved yet")).toBeVisible();
  const check = page.getByTestId("captain-check-4");
  for (const text of ["Test Captain", "Hasn't opened their team page yet", "8 players, 0 with a photo", "Gambled, not opened"]) await expect(check).toContainText(text);
  await expect(page.getByTestId("captain-check-5")).toContainText("No account for Mehraj yet");
  expect(sent).toEqual(["/", "/teams/4"]);
  await expect(page.getByText("Most viewed pages")).toBeVisible();
  expect((await sql<{ path: string }>("select path from public.page_counts")).map((r) => r.path)).toEqual(expect.arrayContaining(["/", "/teams/4"]));
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/dashboard-${info.project.name}.png`, fullPage: true });

  // Only an admin has it, by the menu or by its address.
  await visitor.goto("/teams");
  await expect(visitor.getByRole("link", { name: "Teams" }).first()).toBeAttached();
  await expect(visitor.getByRole("link", { name: "Dashboard" })).toHaveCount(0);
  const other = await open(captain);
  await other.goto("/dashboard");
  await expect(other).toHaveURL(/\/login$/);
  await expect(other.getByRole("link", { name: "Dashboard" })).toHaveCount(0);

  if (info.project.name !== "laptop") return; // the console is for laptops
  const laptop = await open(admin);
  await laptop.goto("/console");
  await expect(laptop.getByTestId("gambled-4")).toContainText("Gambled, not opened", { timeout: 20_000 });
  await expect(laptop.getByTestId("gambled-5")).toContainText("Not gambled");
  await expect(laptop.getByRole("heading", { name: "Gambles", exact: true })).toBeVisible();
  if (process.env.SHOTS) await laptop.screenshot({ path: `${process.env.SHOTS}/console-gambled.png`, fullPage: true });
});

const PATHS: Record<string, RegExp> = {
  Gamble: /\/captain$/, Dashboard: /\/dashboard$/, People: /\/admin$/, "Team colours": /\/admin\/colours$/, "Change log": /\/admin\/log$/,
};

test("the menu leads each role to its own page", async ({ browser, baseURL }, info) => {
  await resetDb();
  const roles = await Promise.all([createUser("viewer"), createUser("captain", 4), createUser("admin")]);
  const phone = info.project.name === "phone";
  const own = [[], ["Gamble"], ["Dashboard", "Match console", "People", "Team colours", "Change log"]];
  for (const [i, user] of roles.entries()) {
    const context = await browser.newContext({ ...info.project.use, ...(phone && { viewport: { width: 360, height: 740 } }), baseURL });
    await context.addInitScript(() => localStorage.setItem("bbc-intro-seen", "1"));
    await addSession(context, user, baseURL!);
    const page = await context.newPage();
    await page.goto("/teams");
    const menu = page.getByRole("navigation", { name: "Main" });
    // Phones keep everything but the first four behind "More".
    const more = page.getByRole("dialog", { name: "More" });
    const openMore = () => (phone ? menu.getByRole("button", { name: "More" }).click() : Promise.resolve());
    const main = ["Home", "Table", "Matches", "Teams"];
    await expect(menu.getByRole("link")).toHaveText(phone ? main : [...main, "Awards", "Gallery", ...own[i]!]);
    if (phone) {
      await openMore();
      await expect(more.getByRole("link")).toHaveText(["Awards", "Gallery", "Rules", ...own[i]!, /^Your account/]);
      await page.keyboard.press("Escape");
      await expect(more).toBeHidden();
    }
    // Every word fits its own space.
    expect(await menu.getByRole("link").evaluateAll((links) => links.filter((a) => a.scrollWidth > a.clientWidth).map((a) => a.textContent))).toEqual([]);
    for (const name of own[i]!) {
      await openMore();
      await (phone ? more : menu).getByRole("link", { name }).click();
      await expect(page).toHaveURL(PATHS[name] ?? /\/console$/, { timeout: 20_000 });
      await expect(phone ? menu.getByRole("button", { name: "More" }) : menu.getByRole("link", { name })).toHaveAttribute("aria-current", phone ? "true" : "page");
      await expect(more).toBeHidden();
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/menu-${i}-${name.replace(" ", "-")}-${info.project.name}.png` });
    }
    await menu.getByRole("link", { name: "Teams" }).click();
    await expect(page).toHaveURL(/\/teams$/);
    if (process.env.SHOTS && !phone) {
      for (const width of [1280, 1024, 1023, 768]) {
        await page.setViewportSize({ width, height: 500 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
        await page.screenshot({ path: `${process.env.SHOTS}/menu-${i}-${width}.png` });
      }
      await page.screenshot({ path: `${process.env.SHOTS}/menu-${i}-narrow.png` });
    }
    await context.close();
  }
});
