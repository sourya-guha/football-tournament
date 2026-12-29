import { expect, test, type Page } from "@playwright/test";
import { resetDb, sql } from "../helpers/db";
import { createSquads, createUser, PASSWORD, playMatch } from "../helpers/factories";

test.beforeAll(async () => {
  await resetDb();
});

async function logIn(page: Page, email: string, password = PASSWORD) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
}

/** In the top menu on a laptop, on the account page on a phone. */
async function openAdminPage(page: Page, name: string) {
  if (test.info().project.name === "phone") {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Your account" })).toBeVisible({ timeout: 20_000 });
  }
  await page.getByRole("link", { name, exact: true }).click();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible({ timeout: 20_000 });
}

test("a viewer cannot reach admin, and gets in on a network that blocks the login service", async ({ page }) => {
  const { email } = await createUser("viewer");
  await page.goto("/login?next=/admin");
  await logIn(page, email);
  await expect(page.getByRole("heading", { name: "Your account" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("ask the admin to set up your account")).toBeVisible();
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login$/);
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/:\d+\/$/);
  await page.goto("/login");
  await page.route("**/auth/v1/**", (route) => route.abort());
  await logIn(page, email, "wrong-password");
  await expect(page.getByText("don't match an account")).toBeVisible({ timeout: 20_000 });
  await logIn(page, email);
  await expect(page.getByRole("heading", { name: "Your account" })).toBeVisible({ timeout: 20_000 });
});

test("a wrong password is explained", async ({ page }) => {
  const user = await createUser("viewer");
  await page.goto("/login");
  await logIn(page, user.email, "not-the-password");
  await expect(page.getByText("don't match an account")).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/login-${test.info().project.name}.png` });
});

test("an admin makes someone a captain and sets a team colour", async ({ page }) => {
  await resetDb();
  const [admin, person] = await Promise.all([createUser("admin"), createUser("viewer", null, "Test Captain")]);
  await page.goto("/login?next=/admin");
  await logIn(page, admin.email);
  await expect(page.getByRole("heading", { name: "People" })).toBeVisible({ timeout: 20_000 });
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/admin-${test.info().project.name}.png` });
  await page.getByLabel("Find a person").fill(person.email);
  const row = page.getByRole("listitem").filter({ hasText: "Test Captain" });
  await row.getByLabel("Role").selectOption("captain");
  await expect(row.getByRole("button", { name: "Save" })).toBeDisabled();
  await row.getByLabel("Team").selectOption({ label: "Gooners FC" });
  await row.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Test Captain is now captain")).toBeVisible();

  await openAdminPage(page, "Team colours");
  await page.getByLabel("Gooners FC").fill("#d02030");
  await page.getByRole("listitem").filter({ hasText: "Gooners FC" }).getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Gooners FC's colour saved")).toBeVisible();
  await openAdminPage(page, "Change log");
  await expect(page.getByText("Set team colour").first()).toBeVisible();
});

test("the change log tells what happened in sentences", async ({ page }) => {
  await resetDb();
  const admin = await createUser("admin");
  await createSquads([4, 5]);
  await playMatch(1, "finished", admin, { home: 1 });
  const award = (kind: string, team: number, announce: boolean, seen: string) =>
    sql(`select public.save_award($1, null, $2::smallint, null, '', $3, ${seen}, $4)`, [kind, team, announce, admin.id]);
  const seen = "(select updated_at from public.awards)";
  await award("winner", 4, false, "null");
  await award("winner", 4, true, seen);
  await award("winner", 5, true, seen);
  await sql("select public.withdraw_award((select id from public.awards), (select updated_at from public.awards), $1)", [admin.id]);
  await sql("select public.set_poster_hidden(4::smallint, true, $1)", [admin.id]);
  await sql("select public.set_poster_hidden(4::smallint, false, $1)", [admin.id]);
  await page.goto("/login?next=/admin/log");
  await logIn(page, admin.email);
  await expect(page.getByRole("heading", { name: "Change log", level: 1 })).toBeVisible({ timeout: 20_000 });
  for (const line of [
    "Showed the poster of Inter Mommy again", "Hid the poster of Inter Mommy",
    'Withdrew the Winner award from Gooners FC. It is "To be announced" again', "Corrected the Winner award from Inter Mommy to Gooners FC",
    "Announced the Winner award: Inter Mommy", "Chose Inter Mommy for the Winner award, not announced yet",
    "Called full time in Match 1", "Recorded in Match 1: goal, Inter Mommy", "Started Match 1",
  ]) await expect(page.getByText(line, { exact: true })).toBeVisible();
  await expect(page.getByRole("main")).not.toContainText(/[0-9a-f]{8}-[0-9a-f]{4}/);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/log-${test.info().project.name}.png` });
});

test("the live feed is public and holds all 13 matches", async ({ request }) => {
  const res = await request.get("/api/live");
  expect(res.ok()).toBe(true);
  const body = await res.json();
  expect(body.matches).toHaveLength(13);
  expect(body.standings).toHaveLength(6);
});

test("an admin sets a password, but can't make an account", async ({ page, browser, baseURL }) => {
  await resetDb();
  const [admin, person] = await Promise.all([createUser("admin"), createUser("captain", 6, "Soham Test")]);
  await page.goto("/login?next=/admin");
  await logIn(page, admin.email);
  await expect(page.getByRole("heading", { name: "People" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/add a login/i)).toHaveCount(0);

  await page.getByRole("button", { name: "Set password for Soham Test" }).click();
  await page.getByLabel("New password for Soham Test").fill("comeback-12");
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(page.getByText("New password saved. Tell Soham Test what it is")).toBeVisible();
  const context = await browser.newContext();
  const theirs = await context.newPage();
  await theirs.goto(`${baseURL}/login?next=/captain`);
  await logIn(theirs, person.email, "comeback-12");
  await expect(theirs.getByRole("heading", { level: 1, name: "Comeback 11" })).toBeVisible({ timeout: 20_000 });
  await context.close();
  await sql("delete from auth.users where id = $1", [person.id]); // other tests expect the usual password
});
