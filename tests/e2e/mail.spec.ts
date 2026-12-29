import { expect, test, type Page } from "@playwright/test";
import { resetDb, sql } from "../helpers/db";
import { createUser, PASSWORD } from "../helpers/factories";
import { MailCatcher, type CaughtMail } from "../helpers/mail-catcher";

// Only @test.local addresses: they exist nowhere, whatever mailbox the server on this port may be using.
const SLOW = { timeout: 30_000 };
const post = new MailCatcher();
test.describe.configure({ timeout: 240_000 });
test.beforeAll(async () => {
  await resetDb();
  await sql("delete from auth.users where email = 'forgetful-person@test.local'"); // left by a run that was stopped
  await post.start();
});
test.afterAll(() => post.stop());

const mailTo = async (email: string): Promise<CaughtMail> => {
  await expect.poll(() => post.mails.some((m) => m.to === email), SLOW).toBe(true);
  return post.mails.findLast((m) => m.to === email)!;
};
const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-${test.info().project.name}.png` });
};
async function logIn(page: Page, email: string, password: string) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
}

test("someone makes an account through the mailed link", async ({ page, request }) => {
  const email = `new-${Date.now()}@test.local`;
  await page.goto("/login", SLOW);
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Mail me a link" }).click();
  await expect(page.getByText("We sent a link to")).toContainText(email, SLOW);
  await shot(page, "mail-sent");
  await page.getByRole("button", { name: "Send it again" }).click();
  await expect(page.getByText("Sent again.")).toBeVisible(SLOW);
  const { link } = await mailTo(email);

  // A mail scanner that opens the link uses nothing up.
  expect((await request.get(link)).ok()).toBe(true);
  expect(await sql("select 1 from public.profiles where email = $1", [email])).toEqual([]);

  await page.goto(link, SLOW);
  await expect(page.getByRole("heading", { level: 1, name: "Finish your account" })).toBeVisible(SLOW);
  await shot(page, "finish-sign-up");
  await page.getByLabel("Your name").fill("New Person");
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText(`You're logged in as ${email}.`)).toBeVisible(SLOW);
  expect(await sql("select display_name, role, email_unchecked from public.profiles where email = $1", [email]))
    .toEqual([{ display_name: "New Person", role: "viewer", email_unchecked: false }]);
  await sql("delete from auth.users where email = $1", [email]);
});

test("a forgotten password is replaced, and the other device is logged out", async ({ page, browser, baseURL }) => {
  const person = await createUser("viewer", null, "Forgetful Person");
  const context = await browser.newContext();
  const other = await context.newPage();
  await other.goto(`${baseURL}/login`, SLOW);
  await logIn(other, person.email, PASSWORD);
  await expect(other.getByRole("heading", { name: "Your account" })).toBeVisible(SLOW);

  await page.goto("/login", SLOW);
  await page.getByRole("button", { name: "Forgot your password?" }).click();
  await page.getByLabel("Email").fill("nobody-here@test.local");
  await page.getByRole("button", { name: "Mail me a link" }).click();
  await expect(page.getByText("has an account, a link is on its way")).toBeVisible(SLOW);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.getByRole("button", { name: "Forgot your password?" }).click();
  await page.getByLabel("Email").fill(person.email);
  await page.getByRole("button", { name: "Mail me a link" }).click();
  await expect(page.getByText("has an account, a link is on its way")).toContainText(person.email, SLOW);

  const { link } = await mailTo(person.email);
  expect(post.mails.some((m) => m.to === "nobody-here@test.local")).toBe(false);
  await page.goto(link, SLOW);
  await page.getByLabel("New password").fill("brand-new-one");
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByText(`You're logged in as ${person.email}.`)).toBeVisible(SLOW);

  await other.reload(SLOW);
  await expect(other.getByRole("heading", { level: 1, name: "Log in" })).toBeVisible(SLOW);
  await logIn(other, person.email, PASSWORD);
  await expect(other.getByText("don't match an account")).toBeVisible(SLOW);
  await context.close();
  await sql("delete from auth.users where id = $1", [person.id]);
});

test("a mail that can't be sent is explained", async ({ page }) => {
  post.broken = true;
  try {
    await page.goto("/login?ask=create", SLOW);
    await page.getByLabel("Email").fill("unlucky@test.local");
    await page.getByRole("button", { name: "Mail me a link" }).click();
    await expect(page.getByText("The mail could not be sent.")).toBeVisible(SLOW);
    await expect(page.getByLabel("Email")).toHaveValue("unlucky@test.local");
  } finally {
    post.broken = false;
  }
});

test("other websites can't ask for mails or use links", async ({ request }) => {
  for (const path of ["/api/mail-link", "/api/new-password"]) {
    expect((await request.post(path, { data: {}, headers: { "sec-fetch-site": "cross-site" } })).status()).toBe(403);
  }
  expect((await request.post("/api/signup", { data: {} })).status()).toBe(404); // the old way in
});
