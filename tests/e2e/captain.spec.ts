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

test("a gamble is sealed, changed, locked at kickoff and opened at half time", async ({ page }) => {
  await resetDb();
  const [organizer, captain] = await Promise.all([createUser("organizer"), createUser("captain", 4)]);
  await createSquads([4, 5]);
  const sent: string[] = [];
  page.on("request", (r) => sent.push(`${r.url()} ${r.postData() ?? ""}`));
  await open(page, captain);

  const seal = async (pick: string) => {
    await page.getByLabel(/Match 1, against Gooners FC/).check();
    await page.getByLabel(pick).check();
    await page.getByRole("button", { name: "Seal my gamble" }).click();
    await expect(page.getByText("Sealed. You can change it until kickoff.")).toBeVisible();
    return (await page.getByTestId("gamble-code").textContent())!;
  };
  const first = await seal("We lose");
  await shot(page, "sealed");
  await page.getByRole("button", { name: "Change my gamble" }).click();
  await shot(page, "form");
  const second = await seal("We win");
  expect(second).not.toBe(first);
  for (const code of [first, second]) {
    expect(sent.some((s) => s.includes(code) || s.includes(code.replace("-", "")))).toBe(false);
  }

  await expect(page.getByTestId("gambled-4")).toContainText("Gambled, not opened");
  await expect(page.getByTestId("gambled-5")).toContainText("Not gambled");

  // The code and choice are still on this phone after a reload.
  await page.reload();
  await expect(page.getByTestId("gamble-code")).toHaveText(second);
  await expect(page.getByText("We win")).toBeVisible();

  await playMatch(1, "first_half", organizer);
  await expect(page.getByText(/^Locked\./)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Change my gamble" })).toHaveCount(0);
  await expect(page.getByText("Squads locked when the first match kicked off")).toBeVisible();

  await sql("select public.end_first_half(1::smallint, (select version from public.matches where id = 1), $1)", [organizer.id]);
  await page.getByRole("button", { name: "Open my gamble" }).click({ timeout: 15_000 });
  await expect(page.getByText("Opened. Everyone can see it now.")).toBeVisible();
  await expect(page.getByTestId("gambled-4")).toContainText("Opened: a win", { timeout: 15_000 });
  await expect.poll(async () => (await (await page.request.get("/api/live")).json()).openedGambles).toMatchObject([{ teamId: 4, pick: "win" }]);
});
