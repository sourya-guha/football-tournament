import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { resetDb } from "../helpers/db";
import { createUser, PASSWORD } from "../helpers/factories";

const FIRST_VISIT = { timeout: 30_000 };
test.describe.configure({ timeout: 120_000 });
const SCRIPTS = "**/_next/static/chunks/**/*.js*";
/** Only the file that draws the rings holds this. `next dev` also names a small list of files after them. */
const isRings = (script: string) => script.includes("gl_FragCoord");

const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}-${test.info().project.name}.png` });
};
const rings = (page: Page) => page.getByTestId("rings");

test("someone can log in while the rings' script is still on its way", async ({ page }) => {
  await resetDb();
  const user = await createUser("viewer");
  let asked = 0;
  await page.route(SCRIPTS, async (route) => {
    const response = await route.fetch();
    if (isRings(await response.text())) asked++; // never answered
    else await route.fulfill({ response });
  });
  await page.goto("/login", FIRST_VISIT);
  await expect.poll(() => asked, FIRST_VISIT).toBeGreaterThan(0);
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password").fill("not-the-password");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByText("don't match an account")).toBeVisible();
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.locator("canvas")).toHaveCount(0); // still not there
  await expect(page.getByRole("heading", { name: "Your account" })).toBeVisible(FIRST_VISIT);
  expect(asked).toBe(1);
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test("the rings move behind the box, and rest while hidden", async ({ page }) => {
  await page.goto("/login", FIRST_VISIT);
  // A test computer without a graphics chip may already have found itself slow.
  await expect(rings(page)).toHaveAttribute("data-rings", /moving|still/, FIRST_VISIT);
  await expect(page.locator("canvas")).toHaveCount(1);
  await shot(page, "login-rings");
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(rings(page)).toHaveAttribute("data-rings", "still");
  await page.getByRole("button", { name: "Create an account" }).click();
  await expect(page.getByRole("heading", { name: "Create an account" })).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(1); // the same light behind every form
  await shot(page, "login-create");
});

test("reduced motion gets a still picture", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/login", FIRST_VISIT);
  await expect(rings(page)).toHaveAttribute("data-rings", "still", FIRST_VISIT);
  const picture = () => page.screenshot({ mask: [page.locator("input")] });
  await page.waitForTimeout(500);
  const first = await picture();
  await page.waitForTimeout(700);
  expect((await picture()).equals(first)).toBe(true);
});

test("without WebGL the glow stays and the form works", async ({ page }) => {
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  let loaded = false;
  page.on("response", async (r) => { if (/_next.*\.js/.test(r.url()) && isRings(await r.text().catch(() => ""))) loaded = true; });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/login", FIRST_VISIT);
  await expect.poll(() => loaded, FIRST_VISIT).toBe(true);
  await page.waitForTimeout(300);
  await expect(page.locator("canvas")).toHaveCount(0);
  await shot(page, "login-glow");
  await page.getByRole("button", { name: "Forgot your password?" }).click();
  await expect(page.getByRole("button", { name: "Mail me a link" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("the page a mailed link leads to looks the same, and explains a bad link", async ({ page }) => {
  await page.goto(`/reset-password#${"x".repeat(43)}`, FIRST_VISIT);
  await expect(page.getByRole("heading", { level: 1, name: "Choose a new password" })).toBeVisible();
  await expect(rings(page)).toHaveAttribute("data-rings", /moving|still/, FIRST_VISIT);
  await expect(page).toHaveURL(/\/reset-password$/); // the link's secret is gone from the address bar
  await shot(page, "new-password");
  await page.getByLabel("New password").fill(PASSWORD);
  await page.getByRole("button", { name: "Save new password" }).click();
  await expect(page.getByText("That link has expired or was already used")).toBeVisible(FIRST_VISIT);
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"]).exclude("nextjs-portal").analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  await page.getByRole("link", { name: "Ask for a new link" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Forgot your password?" })).toBeVisible(FIRST_VISIT);
});

test("on a phone the login pages end with the form, not the footer", async ({ page }) => {
  for (const path of ["/login", "/finish-sign-up", "/reset-password"]) {
    await page.goto(path, FIRST_VISIT);
    await expect(page.locator("main").getByRole("heading").first()).toBeVisible(FIRST_VISIT);
    await expect(page.locator("footer")).toBeVisible({ visible: test.info().project.name !== "phone" });
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await shot(page, `door${path.replace("/", "-")}`);
  }
});
