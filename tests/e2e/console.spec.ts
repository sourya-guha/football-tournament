import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type BrowserContext, type Locator, type Page } from "@playwright/test";
import type { AppUser } from "@/lib/server/roles";
import { addSession } from "../helpers/browser-session";
import { resetDb, sql } from "../helpers/db";
import { createLineups, createSquads, createUser, getMatch, placeGamble, playGroupStage, playMatch } from "../helpers/factories";

let admin: AppUser;

const shot = async (page: Page, name: string) => {
  if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, `${name}.png`) });
};
const hold = (button: Locator) => button.click({ delay: 1200 });
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const player = (page: Page, name: string) => page.getByRole("button", { name: new RegExp(`${name}( |$)`) });
const pad = (page: Page, name: string) => page.getByRole("group", { name: "Events" }).getByRole("button", { name });
const log = (page: Page) => page.getByTestId("event-log").getByRole("listitem");
const synced = (page: Page) => expect(page.getByTestId("connection")).toHaveText("Synced", { timeout: 15_000 });
const score = (page: Page, text: string) => expect(page.getByTestId("score")).toContainText(text);
const events = () =>
  sql<{ type: string; voided: boolean }>("select type::text, voided_at is not null as voided from public.match_events order by half, clock_ms");

async function open(context: BrowserContext, user: AppUser, baseURL: string, url: string) {
  await addSession(context, user, baseURL);
  const page = await context.newPage();
  await page.goto(url);
  return page;
}

test.beforeEach(async () => {
  await resetDb();
  admin = await createUser("admin");
  await createSquads();
});

test("only admins get in", async ({ context, page, baseURL }) => {
  const state = await page.request.get("/console/state?match=1");
  expect(state.status()).toBe(401);
  await addSession(context, await createUser("viewer"), baseURL!);
  await page.goto("/console/1");
  await expect(page.getByText("This page is for admins")).toBeVisible();
  expect((await page.request.get("/console/state?match=1")).status()).toBe(403);
  expect((await page.request.post("/console/sync", { data: {} })).status()).toBe(403);
});

test("the day's list and line-ups lead to kickoff", async ({ context, baseURL }) => {
  const page = await open(context, admin, baseURL!, "/console");
  await expect(page.getByText("Next, set line-ups")).toBeVisible();
  await button(page, "Add 5 minutes").click();
  await expect(page.getByTestId("delay")).toContainText("+5 min");
  await button(page, /Shorten .* before Match 8/).click();
  await expect(page.getByText(/Lunch, 10 min/)).toBeVisible();
  await shot(page, "list");
  // Every team name keeps to one line on a narrow phone.
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: 360, height: 740 });
  const names = page.locator("ol a").getByText(/^(NP Oh Yeah FC|Khela Hobe Syndicate|Revengers FC|Inter Mommy|Gooners FC|Comeback 11|Qualifier 1 winner)$/);
  await expect(names).toHaveCount(19);
  for (const box of await names.evaluateAll((all) => all.map((n) => n.getBoundingClientRect().height))) expect(box).toBeLessThan(30);
  await page.setViewportSize(size);

  await page.getByRole("link", { name: /Match 1\b/ }).first().click();
  await expect(page.getByTestId("start-reasons")).toContainText("Choose 6 more starters");
  await expect(button(page, "Hold to start match")).toBeDisabled();
  for (const team of [4, 5]) {
    for (let n = 1; n <= 6; n++) {
      await page.getByRole("radiogroup", { name: `#${n} Player ${team}-${n}` }).getByText(n === 1 ? "Keeper" : "Starts").click();
    }
  }
  await expect(page.getByText("Ready to start.")).toHaveCount(2);
  await button(page, "Add player").first().click();
  await page.getByLabel("Name").fill("Late Arrival");
  await page.getByLabel("Jersey number").fill("77");
  await page.getByRole("dialog").getByRole("button", { name: "Add player" }).click();
  await expect(page.getByRole("radiogroup", { name: "#77 Late Arrival" })).toBeVisible();
  await expect(page.getByText("Ready to start.")).toHaveCount(2);
  await shot(page, "lineups");
  await hold(button(page, "Hold to start match"));
  await button(page, "Start anyway").click(); // no captain has gambled
  await expect(page.getByTestId("phase")).toContainText("First half");
  await shot(page, "live");
});

test("a full match, with a refresh and a gamble opened at half time", async ({ context, baseURL }) => {
  await createLineups(1);
  await placeGamble(1, 4, "win");
  for (const [match, team] of [[4, 1], [2, 2], [2, 3], [5, 5], [3, 6]] as const) await placeGamble(match, team, "win");
  const page = await open(context, admin, baseURL!, "/console/1");
  await hold(button(page, "Hold to start match"));
  await expect(page.getByTestId("phase")).toContainText("First half");

  // Goal and assist, by tapping.
  await player(page, "Player 4-3").click();
  await pad(page, "Goal").first().click();
  await expect(page.getByTestId("prompt")).toContainText("Who assisted");
  await player(page, "Player 4-4").click();
  await score(page, "Inter Mommy 1");
  await expect(log(page).first()).toContainText("assist #4 Player 4-4");

  // Substitution, then a red card by keyboard.
  await player(page, "Player 5-6").click();
  await pad(page, "Substitution").click();
  await player(page, "Player 5-7").click();
  await expect(page.getByRole("group", { name: "Gooners FC on the pitch" })).toContainText("Player 5-7");
  await page.keyboard.press("8");
  await page.keyboard.press("r");
  await expect(page.getByTestId("suspended")).toContainText(/Player 5-2.*Off for (10:00|9:5\d)/);
  await expect(page.getByRole("group", { name: "Gooners FC on the pitch" }).getByRole("button")).toHaveCount(5);

  // Team-only corner, a foul and Ctrl+Z.
  await page.keyboard.press("q");
  await page.keyboard.press("c");
  await page.keyboard.press("2");
  await page.keyboard.press("f");
  await expect(log(page)).toHaveCount(5);
  await page.keyboard.press("Control+z");
  await expect(log(page).first()).toContainText("undone");
  await button(page, "2 min stoppage").click();
  await expect(page.getByTestId("phase")).toContainText("2 min stoppage announced");
  await synced(page);

  // Every live control fits on a laptop.
  if (test.info().project.name === "laptop") {
    for (const name of ["Half time", "More", "Undo last"]) await expect(button(page, new RegExp(name)).first()).toBeInViewport({ ratio: 1 });
    await expect(pad(page, "Substitution")).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight)).toBe(true);
  }
  await shot(page, "live-events");

  // The clock survives a refresh in the middle of a half.
  await sql("update public.matches set h1_started_at = h1_started_at - interval '14 minutes' where id = 1");
  await page.reload();
  await expect(page.getByTestId("clock")).toHaveText(/^13:00 \+1:\d\d$/);
  await expect(log(page)).toHaveCount(5);
  await score(page, "Inter Mommy 1");
  await shot(page, "live-stoppage");

  await hold(button(page, "Half time"));
  await expect(page.getByTestId("gamble-4")).toContainText("Not opened yet", { timeout: 15_000 });
  await expect(page.getByTestId("gamble-5")).toContainText("No gamble on this match");
  await shot(page, "half-time");
  await button(page, "Open gambles").click(); // a tap is not enough
  await expect(page.getByText("Keep holding until the bar fills")).toBeVisible();
  await expect(page.getByTestId("gamble-4")).toContainText("Not opened yet");
  await hold(button(page, "Open gambles"));
  await expect(page.getByTestId("gamble-4")).toContainText("Opened: a win", { timeout: 15_000 });
  await expect(button(page, "Open gambles")).toHaveCount(0);
  await shot(page, "half-time-opened");

  await player(page, "Player 4-5").click();
  await expect(page.getByTestId("prompt")).toContainText("Player 4-5: what happened?");
  await hold(button(page, "Start second half"));
  await expect(page.getByTestId("phase")).toContainText("Second half");
  await hold(button(page, "Full time"));
  await expect(page.getByTestId("outcome")).toHaveText("Inter Mommy win");
  await synced(page);
  expect((await getMatch(1)).status).toBe("finished");
  expect((await events()).map((e) => `${e.type}${e.voided ? " undone" : ""}`)).toEqual(["goal", "sub", "red", "corner", "foul undone"]);

  // A correction after full time.
  await log(page).filter({ hasText: "Goal" }).getByRole("button", { name: "Undo" }).click();
  await expect(page.getByTestId("outcome")).toHaveText("A draw");
  await shot(page, "finished");
});

test("long names and big squads fit a small laptop window", async ({ context, baseURL }) => {
  await sql(`insert into public.players (team_id, name, jersey_no, position)
    select 4, 'Substitute Number ' || n, n, 'FWD' from generate_series(20, 33) n`);
  await sql("update public.players set name = 'Soumyadeep Chattopadhyay Junior' where jersey_no in (3, 5, 21)");
  await playMatch(1, "first_half", admin, { home: 6, away: 5 });
  const page = await open(context, admin, baseURL!, "/console/1");
  await page.setViewportSize({ width: 1366, height: 650 });
  await synced(page);
  await player(page, "Player 4-4").click();
  await page.keyboard.press("x");
  await expect(page.getByTestId("prompt")).toContainText("Who comes on for #4");
  await button(page, "3 min stoppage").click();
  await page.mouse.move(0, 0);
  await shot(page, "crowded");
  for (const target of [button(page, "Half time"), button(page, /Undo last/), pad(page, "Substitution"), log(page).first()]) {
    await expect(target).toBeInViewport({ ratio: 1 });
  }
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight)).toBe(true);
  // Nothing on the pad is smaller than 56px.
  const small = await page.getByRole("main").getByRole("button").evaluateAll((all) => all.map((b) => b.getBoundingClientRect()).filter((r) => r.height < 56 || r.width < 56).length);
  expect(small).toBe(0);
  // A big bench scrolls to the last player.
  await player(page, "Substitute Number 33").click();
  await expect(page.getByRole("group", { name: "Inter Mommy on the pitch" })).toContainText("Substitute Number 33");
});

test("two players swap, one of them going in goal", async ({ context, baseURL }) => {
  await playMatch(1, "first_half", admin);
  const page = await open(context, admin, baseURL!, "/console/1");
  await synced(page);
  const home = page.getByRole("region", { name: "Inter Mommy" });
  const inGoal = home.getByRole("button").filter({ has: page.getByLabel("In goal") });
  await expect(inGoal).toContainText("Player 4-1");
  await home.getByRole("button", { name: "Change goalkeeper" }).click();
  await expect(page.getByTestId("prompt")).toContainText("Who goes in goal for Inter Mommy?");
  await shot(page, "change-goalkeeper");
  await player(page, "Player 4-4").click();
  await expect(log(page).first()).toContainText("New goalkeeper, #4 Player 4-4");
  await expect(inGoal).toContainText("Player 4-4");
  // Someone on the bench has to come on first.
  await page.keyboard.press("k");
  await player(page, "Player 4-7").click();
  await expect(page.getByTestId("prompt")).toContainText("Record the substitution first");
  await expect(log(page)).toHaveCount(1);
  // By keyboard: the player, then K.
  await page.keyboard.press("9");
  await page.keyboard.press("k");
  await expect(log(page).first()).toContainText("New goalkeeper, #3 Player 5-3");
  await page.keyboard.press("Control+z");
  await synced(page);
  expect((await events()).map((e) => `${e.type}${e.voided ? " undone" : ""}`).sort()).toEqual(["keeper", "keeper undone"]);
  await page.reload();
  await expect(inGoal).toContainText("Player 4-4");
});

test("nothing is lost or doubled offline", async ({ context, baseURL }) => {
  await playMatch(1, "first_half", admin);
  const page = await open(context, admin, baseURL!, "/console/1");
  await synced(page);
  await context.setOffline(true);
  for (const key of ["3", "g", "Escape", "9", "s", "4", "f"]) await page.keyboard.press(key);
  await score(page, "Inter Mommy 1");
  await expect(page.getByTestId("connection")).toContainText("Offline, still recording (3 waiting)");
  await hold(button(page, "Half time"));
  await expect(page.getByTestId("phase")).toContainText("Half time");
  await expect(page.getByText("it can't open gambles yet")).toBeVisible();
  await shot(page, "offline");
  expect(await events()).toHaveLength(0);

  // The page loads again but the server still can't be used: everything is still there.
  await page.route(/\/console\/(sync|state)/, (route) => route.abort());
  await context.setOffline(false);
  page.on("dialog", (d) => void d.accept());
  await page.reload();
  await score(page, "Inter Mommy 1");
  await expect(page.getByTestId("phase")).toContainText("Half time");

  // One answer is lost after the server has done the work.
  await page.unroute(/\/console\/(sync|state)/);
  let lost = 0;
  await page.route("**/console/sync", async (route) => {
    if (lost++ > 0) return route.continue();
    await route.fetch();
    await route.abort();
  });
  await synced(page);
  expect(lost).toBeGreaterThan(4);
  expect((await events()).map((e) => e.type)).toEqual(["goal", "shot", "foul"]);
  expect(await getMatch(1)).toMatchObject({ status: "half_time", version: 2 });
  await expect(log(page)).toHaveCount(3);
});

test("two laptops record together", async ({ browser, context, baseURL }) => {
  await playMatch(1, "first_half", admin);
  const page = await open(context, admin, baseURL!, "/console/1");
  const other = await browser.newContext({ baseURL, viewport: { width: 1366, height: 768 } });
  const second = await open(other, await createUser("admin", null, "admin2"), baseURL!, "/console/1");
  await synced(page);
  await synced(second);
  await Promise.all([
    (async () => { for (const k of ["3", "g", "Escape"]) await page.keyboard.press(k); })(),
    (async () => { for (const k of ["9", "g", "Escape"]) await second.keyboard.press(k); })(),
  ]);
  for (const p of [page, second]) {
    await expect(log(p)).toHaveCount(2);
    await score(p, "Inter Mommy 1, Gooners FC 1");
  }
  // Ctrl+Z takes back this laptop's own goal only.
  await second.keyboard.press("Control+z");
  await score(page, "Inter Mommy 1, Gooners FC 0");

  // Both call half time while one is offline: the first counts, and the other is told.
  await other.setOffline(true);
  await hold(button(second, "Half time"));
  await expect(second.getByTestId("phase")).toContainText("Half time");
  await hold(button(page, "Half time"));
  await synced(page);
  await other.setOffline(false);
  await expect(second.getByText("Another laptop had already recorded that")).toBeVisible({ timeout: 15_000 });
  await synced(second);
  expect((await getMatch(1)).version).toBe(2);
  await other.close();
});

test("a refused change stays until it is discarded", async ({ context, baseURL }) => {
  await playMatch(1, "first_half", admin);
  const page = await open(context, admin, baseURL!, "/console/1");
  await synced(page);
  await context.setOffline(true);
  await page.keyboard.press("3");
  await page.keyboard.press("f");
  await expect(log(page)).toHaveCount(1);
  await sql("select public.undo_match_state(1::smallint, 1, $1)", [admin.id]);
  await context.setOffline(false);
  await expect(page.getByText("Not accepted: Foul, #3 Player 4-3.")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("connection")).toHaveText("1 event refused");
  await shot(page, "refused");
  await button(page, "Discard").click();
  await button(page, "Discard for good").click();
  await synced(page);
});

test("corrections: edit, add, undo a state, copy a line-up, walkover", async ({ context, baseURL }) => {
  await playMatch(1, "finished", admin, { home: 1 });
  const page = await open(context, admin, baseURL!, "/console/1");
  const dialog = page.getByRole("dialog");
  await log(page).first().getByRole("button", { name: "Edit" }).click();
  await dialog.getByLabel("Player").selectOption({ label: "#3 Player 4-3" });
  await dialog.getByLabel("Time into that half").fill("7:05");
  await button(page, "Save changes").click();
  await expect(log(page).first()).toContainText("07:05");
  await expect(log(page).first()).toContainText("Goal, #3 Player 4-3");

  await button(page, "Add missed event").click();
  await page.keyboard.press("g"); // a dialog is open, so this is not a shortcut
  await dialog.getByLabel("Team").selectOption({ label: "Gooners FC" });
  await dialog.getByLabel("Player").selectOption({ label: "#4 Player 5-4" });
  await button(page, "Add event").click();
  await expect(page.getByTestId("outcome")).toHaveText("A draw");
  await synced(page);
  expect(await events()).toHaveLength(2);

  await button(page, "More").click();
  await button(page, "Go back to the second half").click();
  await expect(dialog).toContainText("Gambles stay locked");
  await button(page, "Go back to the second half").click();
  await expect(page.getByTestId("phase")).toContainText("Second half");
  await hold(button(page, "Full time"));
  await synced(page);

  await page.goto("/console/5"); // Inter Mommy again, against Comeback 11
  await button(page, "Copy from Match 1").click();
  await expect(page.getByText("Ready to start.")).toHaveCount(1);
  await button(page, "More").click();
  await button(page, "Comeback 11").click();
  await expect(dialog).toContainText("Comeback 11 win 3-0");
  await button(page, "Award it to Comeback 11").click();
  await expect(page.getByTestId("phase")).toHaveText("Walkover");
  await score(page, "Inter Mommy 0, Comeback 11 3");
  expect(await getMatch(5)).toMatchObject({ status: "finished", walkover_winner_id: 6 });
});

test("a missing gamble is explained before kickoff", async ({ context, baseURL }) => {
  await createLineups(1);
  await placeGamble(1, 4, "win");
  const page = await open(context, admin, baseURL!, "/console/1");
  await hold(button(page, "Hold to start match"));
  await expect(page.getByRole("dialog")).toContainText("Mehraj (Gooners FC)");
  await expect(page.getByRole("dialog")).not.toContainText("Inter Mommy");
  await shot(page, "gamble-missing");
  await button(page, "Wait").click();
  expect((await getMatch(1)).status).toBe("scheduled");
  await hold(button(page, "Hold to start match"));
  await button(page, "Start anyway").click();
  await expect(page.getByTestId("phase")).toContainText("First half");
});

test("ten minutes after a red card the team may have six again", async ({ context, baseURL }) => {
  await playMatch(1, "first_half", admin);
  const [red] = await sql<{ id: string }>("select id from public.players where team_id = 5 and jersey_no = 2");
  await sql("select public.record_event(gen_random_uuid(), 1::smallint, 5::smallint, 'red', $1, null, 1::smallint, 5000, now(), $2)", [red!.id, admin.id]);
  await sql("update public.matches set h1_started_at = now() - interval '10 minutes' where id = 1");
  const page = await open(context, admin, baseURL!, "/console/1");
  const pitch = page.getByRole("group", { name: "Gooners FC on the pitch" });
  await expect(pitch.getByRole("button")).toHaveCount(5);
  await button(page, "10 minutes over: bring a player on").click({ timeout: 20_000 });
  await player(page, "Player 5-2").click();
  await expect(pitch).toContainText("Player 5-2");
  await expect(pitch.getByRole("button")).toHaveCount(6);
  await expect(page.getByTestId("suspended")).toHaveCount(0);
  await expect(log(page).first()).toContainText("Player 5-2");
  await synced(page);
});

test("a level knockout has a Golden Period and is settled on penalties", async ({ context, baseURL }) => {
  await playGroupStage(admin);
  await sql("select public.confirm_bracket(array[1,2,3,4]::smallint[], $1)", [admin.id]);
  await playMatch(10, "second_half", admin);
  const page = await open(context, admin, baseURL!, "/console/10");
  await hold(button(page, "Full time"));
  await expect(page.getByTestId("phase")).toContainText(/full time/i);
  await hold(button(page, /Golden Period/));
  await expect(page.getByTestId("phase")).toContainText("Golden Period");
  await shot(page, "golden");
  await hold(button(page, /End.*Golden Period/));
  await expect(page.getByTestId("next-kick")).toHaveText("Next: NP Oh Yeah FC");
  await expect(button(page, "End penalties")).toBeDisabled();
  const kick = async (name: "Scored" | "Missed", next: RegExp) => {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(page.getByTestId("next-kick")).toHaveText(next);
    await page.waitForTimeout(550);
  };
  await page.getByRole("group", { name: "Kicker" }).getByRole("button", { name: /Player 1-2/ }).click();
  await kick("Scored", /Khela Hobe/);
  await kick("Missed", /NP Oh Yeah/);
  await shot(page, "penalties");
  // 3 kicks each: 2 ahead with 1 left can't be caught.
  await kick("Scored", /Khela Hobe/);
  await kick("Missed", /NP Oh Yeah FC have won/);
  // The device that ended the match gets a copy of everything by itself.
  const [download] = await Promise.all([page.waitForEvent("download"), hold(button(page, /^End: /))]);
  expect(download.suggestedFilename()).toMatch(/^bbc-after-match-10-\d{4}\.json$/);
  const copy = JSON.parse(readFileSync(await download.path(), "utf8"));
  expect(JSON.stringify(copy)).toContain("shootout_scored");
  await expect(page.getByText("A backup was saved in this device's Downloads folder.")).toBeVisible();
  await expect(page.getByTestId("outcome")).toHaveText("NP Oh Yeah FC win");
  await synced(page);
  expect(await getMatch(13)).toMatchObject({ home_team_id: 1 });
  expect(await getMatch(12)).toMatchObject({ home_team_id: 2 });
});
