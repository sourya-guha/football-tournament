import { devices, expect, test, type Page } from "@playwright/test";
import type { AppUser } from "@/lib/server/roles";
import { addSession } from "../helpers/browser-session";
import { resetDb, sql } from "../helpers/db";
import { createLineups, createSquads, createUser, playMatch } from "../helpers/factories";

test.describe.configure({ timeout: 180_000 });
test.skip(() => test.info().project.name !== "laptop", "Opens its own phones and laptop");

const FIRST_VISIT = { timeout: 20_000 }; // the first visit compiles the page
const SOON = { timeout: 10_000 };
/** Skips the opening film, which live.spec.ts covers. */
const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/day-${name}.png` });
};
const hold = (page: Page, name: string) => page.getByRole("button", { name }).click({ delay: 1200 });

test("captain, admin and viewer go through a whole match together", async ({ browser, baseURL }) => {
  await resetDb();
  const [admin, dipto, mehraj] = await Promise.all([createUser("admin"), createUser("captain", 4), createUser("captain", 5)]);
  await createSquads();
  await createLineups(1);
  const errors: string[] = [];
  const open = async (path: string, user: AppUser | null, device: "phone" | "laptop") => {
    const context = await browser.newContext(device === "phone" ? devices["Pixel 7"] : { viewport: { width: 1366, height: 768 } });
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
    await expect(page.getByText(/^Sealed\. You can change it until the first match kicks off\./)).toBeVisible(SOON);
  };

  const captain = await open("/captain", dipto, "phone");
  const rival = await open("/captain", mehraj, "phone");
  await seal(captain, "We win");
  await seal(rival, "We win");

  // Before half time the admin's pages and answers give nothing away.
  const laptop = await open("/console/1", admin, "laptop");
  const state = await laptop.request.get("/console/state?match=1");
  expect(await state.json()).toMatchObject({ data: { openedGambles: [] } });

  // The first kickoff locks every gamble, so the four captains without one are named first.
  await hold(laptop, "Hold to start match");
  await expect(laptop.getByRole("dialog")).toContainText("Debu (NP Oh Yeah FC), Hridish (Khela Hobe Syndicate), Tridip (Revengers FC), Soham (Comeback 11)");
  await laptop.getByRole("button", { name: "Start anyway" }).click();
  await expect(laptop.getByTestId("phase")).toContainText("First half", SOON);
  await expect(captain.getByText(/^Locked\./)).toBeVisible({ timeout: 15_000 });

  const viewer = await open("/", null, "phone");
  await viewer.evaluate(() => void ((window as unknown as { kept: boolean }).kept = true));
  await laptop.keyboard.press("3");
  await laptop.keyboard.press("g");
  await laptop.getByRole("button", { name: "No assist" }).click();
  await expect(viewer.getByText("Inter Mommy 1, Gooners FC 0").first()).toBeAttached(SOON);

  await shot(viewer, "goal");

  // One button opens both, but only for the admins, who announce them on the ground.
  await hold(laptop, "Half time");
  await hold(laptop, "Open gambles");
  await expect(laptop.getByTestId("gamble-5")).toContainText("Opened: a win", SOON);
  await expect(laptop.getByTestId("gamble-4")).toContainText("Opened: a win", SOON);

  const known = await (await viewer.request.get("/api/live")).json();
  expect(known.openedGambles).toEqual([]);
  expect(known.gambles.filter((g: { pick: string | null }) => g.pick)).toEqual([]);
  await shot(viewer, "gambles");
  await hold(laptop, "Start second half");
  await expect(laptop.getByTestId("phase")).toContainText("Second half", SOON);
  await hold(laptop, "Full time");
  await expect(laptop.getByTestId("outcome")).toHaveText("Inter Mommy win", SOON);

  await expect(captain.getByText("Opened. Everyone can see it now.")).toBeVisible({ timeout: 15_000 });

  // The site keeps a full copy by itself.
  await expect.poll(async () => (await sql("select name from storage.objects where bucket_id = 'backups'")).length, SOON).toBe(1);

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
  const admin = await createUser("admin");
  await createSquads();
  for (let id = 1; id <= 9; id++) await playMatch(id, "finished", admin, { home: 10 - id });
  await sql("select public.confirm_bracket($1::smallint[], $2)", [[4, 1, 6, 2], admin.id]); // any order will do here
  for (const id of [10, 11, 12]) await playMatch(id, "finished", admin, { home: 1 });
  await playMatch(13, "second_half", admin, { home: 2 });

  const context = await browser.newContext(devices["Pixel 7"]);
  const viewer = await context.newPage();
  await viewer.goto(new URL("/", baseURL).href, FIRST_VISIT);
  await expect(viewer.getByText("Inter Mommy 2").first()).toBeAttached(FIRST_VISIT);
  await sql("select public.end_second_half(13::smallint, (select version from public.matches where id = 13), $1)", [admin.id]);
  await expect(viewer.getByText(/champions/i).first()).toBeVisible(SOON);
  await expect(viewer.getByRole("heading", { level: 1, name: "Inter Mommy", exact: true })).toBeVisible();
  await shot(viewer, "champion");
  await viewer.reload();
  await expect(viewer.getByText(/champions/i).first()).toBeVisible(FIRST_VISIT);
});
