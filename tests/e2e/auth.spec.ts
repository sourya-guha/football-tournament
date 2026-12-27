import { expect, test, type Page } from "@playwright/test";
import { resetDb } from "../helpers/db";
import { createUser, PASSWORD } from "../helpers/factories";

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
    await expect(page.getByRole("heading", { name: "Your account" })).toBeVisible();
  }
  await page.getByRole("link", { name, exact: true }).click();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible({ timeout: 20_000 });
}

test("a new account is a viewer and cannot reach admin", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("Your name").fill("New Person");
  await page.getByLabel("Email").fill(`new-${Date.now()}@example.com`);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Your account" })).toBeVisible();
  await expect(page.getByText("ask the admin to set up your account")).toBeVisible();
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/login$/);
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page).toHaveURL(/:\d+\/$/);
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Log in" })).toBeVisible();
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
  await expect(page.getByRole("heading", { name: "People" })).toBeVisible();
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

test("the live feed is public and holds all 13 matches", async ({ request }) => {
  const res = await request.get("/api/live");
  expect(res.ok()).toBe(true);
  const body = await res.json();
  expect(body.matches).toHaveLength(13);
  expect(body.standings).toHaveLength(6);
});
