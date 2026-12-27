import { devices, expect, test, type BrowserContext, type Page } from "@playwright/test";
import type { AppUser } from "@/lib/server/roles";
import { addSession } from "../helpers/browser-session";
import { resetDb, sql } from "../helpers/db";
import { createLineups, createSquads, createUser, playMatch } from "../helpers/factories";

test.describe.configure({ timeout: 180_000 });
test.skip(() => test.info().project.name !== "laptop", "Opens its own phones and laptop");

const FIRST_VISIT = { timeout: 20_000 }; // the first visit compiles the page
const SOON = { timeout: 10_000 };
/** Skips the opening film, which live.spec.ts covers. */
const seenIntro = (context: BrowserContext) => context.addInitScript(() => localStorage.setItem("bbc-intro-seen", "1"));
const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/day-${name}.png` });
};
const hold = (page: Page, name: string) => page.getByRole("button", { name }).click({ delay: 1200 });

test("captain, organizer and viewer go through a whole match together", async ({ browser, baseURL }) => {
  await resetDb();
  const [organizer, dipto, mehraj] = await Promise.all([createUser("organizer"), createUser("captain", 4), createUser("captain", 5)]);
  await createSquads();
  await createLineups(1);
  const errors: string[] = [];
  const open = async (path: string, user: AppUser | null, device: "phone" | "laptop") => {
    const context = await browser.newContext(device === "phone" ? devices["Pixel 7"] : { viewport: { width: 1366, height: 768 } });
    await seenIntro(context);
    if (user) await addSession(context, user, baseURL!);
    const page = await context.newPage();
    page.on("pageerror", (e) => errors.push(`${path}: ${e.message}`));
    await page.goto(new URL(path, baseURL).href, FIRST_VISIT);
    return page;
  };
  const seal = async (page: Page, pick: string) => {
    await page.getByLabel(/Match 1, against/).check(FIRST_VISIT);
    await page.getByLabel(pick).check();
    await page.getByRole("button", { name: "Seal my gamble" }).click();
    await expect(page.getByTestId("gamble-code")).toBeVisible(SOON);
    return (await page.getByTestId("gamble-code").textContent())!;
  };

  const captain = await open("/captain", dipto, "phone");
  const rival = await open("/captain", mehraj, "phone");
  await seal(captain, "We win");
  const rivalCode = await seal(rival, "We win");

  // Before half time the organizer's pages and answers give nothing away.
  const laptop = await open("/console/1", organizer, "laptop");
  const state = await laptop.request.get("/console/state?match=1");
  expect(await state.json()).toMatchObject({ data: { openedGambles: [], unopenedTeamIds: null } });
  const early = await laptop.request.post("/console/open-gamble", { data: { matchId: 1, teamId: 5, code: rivalCode } });
  expect(await early.json()).toMatchObject({ ok: false });

  await hold(laptop, "Hold to start match");
  await expect(laptop.getByTestId("phase")).toContainText("First half", SOON);
  await expect(captain.getByText(/^Locked\./)).toBeVisible({ timeout: 15_000 });

  const viewer = await open("/", null, "phone");
  await viewer.evaluate(() => void ((window as unknown as { kept: boolean }).kept = true));
  await laptop.keyboard.press("3");
  await laptop.keyboard.press("g");
  await laptop.getByRole("button", { name: "No assist" }).click();
  await expect(viewer.getByText("Inter Mommy 1, Gooners FC 0").first()).toBeAttached(SOON);

  await shot(viewer, "goal");

  // One captain opens on a phone, the other reads the code to the organizer.
  await hold(laptop, "Half time");
  await captain.getByRole("button", { name: "Open my gamble" }).click({ timeout: 15_000 });
  await expect(captain.getByText("Opened. Everyone can see it now.")).toBeVisible(SOON);
  await laptop.getByLabel(/^Code from Mehraj/).fill(rivalCode);
  await laptop.getByTestId("gamble-5").getByRole("button", { name: "Open gamble" }).click();
  await expect(laptop.getByTestId("gamble-5")).toContainText("Opened: a win", SOON);
  await expect(laptop.getByTestId("gamble-4")).toContainText("Opened: a win", SOON);

  if (process.env.SHOTS) await viewer.waitForTimeout(9000); // until both cards are on show
  await shot(viewer, "gambles");
  await hold(laptop, "Start second half");
  await expect(laptop.getByTestId("phase")).toContainText("Second half", SOON);
  await hold(laptop, "Full time");
  await expect(laptop.getByTestId("outcome")).toHaveText("Inter Mommy win", SOON);

  // Won and guessed right: 4 + 1. Lost and guessed wrong: 0 - 1. No reload since kickoff.
  await expect(viewer.getByRole("heading", { level: 1, name: "Full time" })).toBeVisible(SOON);
  expect(await viewer.evaluate(() => (window as unknown as { kept?: boolean }).kept)).toBe(true);
  await viewer.getByRole("navigation").getByRole("link", { name: "Table" }).last().click();
  await expect(viewer.locator("tr[data-team-id='4'] td").last()).toHaveText("5", FIRST_VISIT);
  await expect(viewer.locator("tr[data-team-id='5'] td").last()).toHaveText("−1"); // a real minus sign
  expect(errors).toEqual([]);
});

test("the last whistle of the final crowns the champion everywhere", async ({ browser, baseURL }) => {
  await resetDb();
  const organizer = await createUser("organizer");
  await createSquads();
  for (let id = 1; id <= 9; id++) await playMatch(id, "finished", organizer, { home: 10 - id });
  await sql("select public.confirm_bracket($1::smallint[], $2)", [[4, 1, 6, 2], organizer.id]); // any order will do here
  for (const id of [10, 11, 12]) await playMatch(id, "finished", organizer, { home: 1 });
  await playMatch(13, "second_half", organizer, { home: 2 });

  const context = await browser.newContext(devices["Pixel 7"]);
  await seenIntro(context);
  const viewer = await context.newPage();
  await viewer.goto(new URL("/", baseURL).href, FIRST_VISIT);
  await expect(viewer.getByText("Inter Mommy 2").first()).toBeAttached(FIRST_VISIT);
  await sql("select public.end_second_half(13::smallint, (select version from public.matches where id = 13), $1)", [organizer.id]);
  await expect(viewer.getByText(/champions/i).first()).toBeVisible(SOON);
  await expect(viewer.getByRole("heading", { level: 1, name: "Inter Mommy", exact: true })).toBeVisible();
  await shot(viewer, "champion");
  await viewer.reload();
  await expect(viewer.getByText(/champions/i).first()).toBeVisible(FIRST_VISIT);
});
