import { expect, test } from "@playwright/test";
import { addSession } from "../helpers/browser-session";
import { resetDb, sql } from "../helpers/db";
import { createSquads, createUser } from "../helpers/factories";

test("a visit is counted, and gambles show how they stand", async ({ browser, baseURL }, info) => {
  await resetDb();
  const [admin, organizer] = await Promise.all([createUser("admin"), createUser("organizer"), createUser("captain", 4, "Test Captain")]);
  await createSquads([4]);
  await sql("insert into public.gambles (match_id, team_id, ciphertext, salt, iv, commitment) values (3, 4, 'x', 'x', 'x', 'x')");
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
  await page.goto("/admin");
  const overview = page.getByRole("tabpanel", { name: "Overview" });
  await expect(overview.getByText("Visitors so far")).toBeVisible({ timeout: 20_000 });
  await expect(overview.getByRole("listitem").filter({ hasText: "Inter Mommy" }).first()).toBeVisible();
  const check = page.getByTestId("captain-check-4");
  for (const text of ["Test Captain", "Hasn't opened their team page yet", "8 players, 0 with a photo", "Gambled, not opened"]) await expect(check).toContainText(text);
  await expect(page.getByTestId("captain-check-5")).toContainText("No account for Mehraj yet");
  expect(sent).toEqual(["/", "/teams/4"]);
  await expect(overview.getByText("Most viewed pages")).toBeVisible();
  expect((await sql<{ path: string }>("select path from public.page_counts")).map((r) => r.path)).toEqual(expect.arrayContaining(["/", "/teams/4"]));
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/overview-${info.project.name}.png`, fullPage: true });

  if (info.project.name !== "laptop") return; // the console is for laptops
  const laptop = await open(organizer);
  await laptop.goto("/console");
  await expect(laptop.getByTestId("gambled-4")).toContainText("Gambled, not opened", { timeout: 20_000 });
  await expect(laptop.getByTestId("gambled-5")).toContainText("Not gambled");
  await expect(laptop.getByRole("heading", { name: "Gambles", exact: true })).toBeVisible();
  if (process.env.SHOTS) await laptop.screenshot({ path: `${process.env.SHOTS}/console-gambled.png`, fullPage: true });
});
