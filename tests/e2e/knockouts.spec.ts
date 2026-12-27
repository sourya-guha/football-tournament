import { expect, test } from "@playwright/test";
import { resetDb } from "../helpers/db";
import { createSquads, createUser, PASSWORD, playGroupStage } from "../helpers/factories";

test("an admin settles a tie, confirms the top four and saves both files", async ({ page }) => {
  await resetDb();
  const admin = await createUser("admin");
  await createSquads();
  // Nine goalless draws leave all six teams level, so only a coin toss can order them.
  await playGroupStage(admin, Object.fromEntries(Array.from({ length: 9 }, (_, i) => [i + 1, { home: 0, away: 0 }])));
  await page.goto("/login?next=/console/knockouts");
  await page.getByLabel("Email").fill(admin.email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("heading", { name: "Coin toss needed" })).toBeVisible({ timeout: 20_000 });
  const toss = page.getByRole("region", { name: /^Coin toss/ });
  for (const name of ["Gooners FC", "Inter Mommy", "Comeback 11", "NP Oh Yeah FC", "Revengers FC"]) {
    await toss.getByRole("button", { name }).click();
  }
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/toss-${test.info().project.name}.png`, fullPage: true });
  await page.getByRole("button", { name: "Record this result" }).click();
  await page.getByRole("button", { name: "Confirm these four teams" }).click();
  await expect(page.getByText("Qualifier 1 and the Eliminator are ready to play")).toBeVisible();
  for (const [link, file] of [["Save full backup", /^bbc-backup-.+\.json$/], ["Save scores for Excel", /^bbc-scores-.+\.csv$/]] as const) {
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: link }).click()]);
    expect(download.suggestedFilename()).toMatch(file);
  }
});
