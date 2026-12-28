import { expect, test, type Page } from "@playwright/test";
import type { AppUser } from "@/lib/server/roles";
import { resetDb, sql } from "../helpers/db";
import { createSquads, createUser, PASSWORD, playMatch } from "../helpers/factories";

const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-${test.info().project.name}.png`, fullPage: true });
};
async function open(page: Page, user: AppUser) {
  await page.goto("/login?next=/captain");
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("heading", { name: "Your gamble" })).toBeVisible({ timeout: 20_000 }); // the first visit compiles the page
}

test("a captain builds a squad with a photo", async ({ page }) => {
  await resetDb();
  await open(page, await createUser("captain", 4));
  await page.getByRole("button", { name: "Add your first player" }).click();
  await page.getByLabel("Photo", { exact: true }).setInputFiles("public/brand/icon-192.png");
  await page.getByLabel("Name").fill("Arjun Sen");
  await page.getByLabel("Jersey number").fill("9");
  await page.getByLabel("Position").selectOption("GK");
  await shot(page, "player");
  await page.getByRole("button", { name: "Save player" }).click();
  await expect(page.getByText("Arjun Sen saved")).toBeVisible();
  await expect(page.getByText("You need 5 more players")).toBeVisible();
  const [row] = await sql<{ photo_path: string }>("select photo_path from public.players");
  expect(row?.photo_path).toMatch(/^4\/.+\.jpg$/);

  await page.getByRole("button", { name: "Add player" }).click();
  await page.getByLabel("Name").fill("Clash");
  await page.getByLabel("Jersey number").fill("9");
  await page.getByRole("button", { name: "Save player" }).click();
  await expect(page.getByText("already wears that number")).toBeVisible();
});

test("a gamble is sealed, changed, locked at kickoff and opens without the captain doing anything", async ({ page }) => {
  await resetDb();
  const [admin, captain] = await Promise.all([createUser("admin"), createUser("captain", 4)]);
  await createSquads();
  await open(page, captain);

  const seal = async (pick: string) => {
    await page.getByLabel(/Match 1, against Gooners FC/).check();
    await page.getByLabel(pick).check();
    await page.getByRole("button", { name: "Seal my gamble" }).click();
    await expect(page.getByText(/^Sealed\. You can change it until the first match kicks off\./)).toBeVisible();
  };
  await seal("We lose");
  await shot(page, "sealed");
  await page.getByRole("button", { name: "Change my gamble" }).click();
  await shot(page, "form");
  await seal("We win");
  await expect(page.getByTestId("gambled-4")).toContainText("Gambled, not opened");
  await expect(page.getByTestId("gambled-5")).toContainText("Not gambled");
  // Every team's name stays on one line, at any width.
  const size = page.viewportSize()!;
  for (const width of [360, 700, 900, 1024, 1366]) {
    await page.setViewportSize({ width, height: size.height });
    for (let id = 1; id <= 6; id++) expect((await page.getByTestId(`gambled-${id}`).boundingBox())!.height, `team ${id} at ${width}`).toBeLessThan(75);
  }
  await page.setViewportSize(size);
  await shot(page, "all-gambles");

  // Only the captain sees the choice, on any device.
  await page.reload();
  await expect(page.getByText("We win")).toBeVisible();

  await playMatch(2, "first_half", admin); // other teams, but it is the day's first kickoff
  await expect(page.getByText(/^Locked\. The first match has kicked off/)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Change my gamble" })).toHaveCount(0);
  await sql("update public.matches set status = 'finished', finished_at = now() where id = 2");
  await playMatch(1, "first_half", admin);
  await expect(page.getByText(/^Locked\. The admin announces/)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Change my gamble" })).toHaveCount(0);
  await expect(page.getByText("Squads locked when the first match kicked off")).toBeVisible();

  await sql("select public.end_first_half(1::smallint, (select version from public.matches where id = 1), $1)", [admin.id]);
  await sql("select public.start_second_half(1::smallint, (select version from public.matches where id = 1), $1)", [admin.id]);
  // Open, but only the admins know what it says until full time.
  await expect(page.getByTestId("gambled-4")).toContainText("OpenedAnnounced on the ground", { timeout: 15_000 });
  expect((await (await page.request.get("/api/live")).json()).openedGambles).toEqual([]);
  await sql("select public.end_second_half(1::smallint, (select version from public.matches where id = 1), $1)", [admin.id]);
  await expect(page.getByText("Opened. Everyone can see it now.")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: /open.*gamble/i })).toHaveCount(0);
  await expect(page.getByTestId("gambled-4")).toContainText("Opened: a win", { timeout: 15_000 });
  await expect.poll(async () => (await (await page.request.get("/api/live")).json()).openedGambles).toMatchObject([{ teamId: 4, pick: "win" }]);
});
