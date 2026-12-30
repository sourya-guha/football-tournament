import { expect, test } from "@playwright/test";
import type { Pick } from "@/lib/types";
import { addSession } from "../helpers/browser-session";
import { resetDb, sql } from "../helpers/db";
import { createSquads, createUser, placeGamble, playMatch } from "../helpers/factories";

test.describe.configure({ timeout: 180_000 });

const PAGES = ["/console", "/console/1", "/console/5", "/dashboard", "/console/knockouts", "/admin", "/admin/log", "/teams/4", "/matches/1", "/matches/5"];
const STATES = ["/console/state", "/console/state?match=1", "/console/state?match=5", "/api/live"];

/** The same data with every list in one fixed order. */
function settled(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(settled).sort((x, y) => (JSON.stringify(x) < JSON.stringify(y) ? -1 : 1));
  if (value === null || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, settled(v)]));
}

/**
 * An admin's whole view must be the same whichever match and pick a captain chose, so nothing in it can be a hint.
 * Players get new ids each time and can come back in another order, so lists are sorted before comparing.
 */
test("before half time an admin can't tell which match or pick a captain chose", async ({ context, baseURL }) => {
  const seen = async (matchId: number, pick: Pick) => {
    await resetDb();
    const admin = await createUser("admin");
    await createSquads([4, 5, 6]);
    const sealed = await placeGamble(matchId, 4, pick);
    await playMatch(1, "first_half", admin);
    const [stored] = await sql<{ id: string }>("select id from public.gambles");
    await context.clearCookies();
    await addSession(context, admin, baseURL!);
    const page = await context.newPage();
    await page.waitForTimeout(2100); // the server may reuse data for a moment
    const words: Record<string, string> = {};
    for (const path of PAGES) {
      const source = await (await page.goto(path, { timeout: 30_000 }))!.text();
      await expect(page.locator("main, [role=main]").first()).toBeVisible({ timeout: 20_000 });
      for (const secret of [stored!.id, sealed.ciphertext]) expect(source.includes(secret), `${path} holds the sealed gamble`).toBe(false);
      expect(/\\?"(opened_)?pick\\?":\\?"(win|loss)/.test(source), `${path} holds a pick`).toBe(false);
      // Clocks and times move by themselves.
      words[path] = (await page.locator("main, [role=main]").first().innerText()).replace(/\d+[:.]\d+/g, "0").replace(/\d+ [A-Z][a-z]+,.*$/gm, "").split("\n").sort().join("\n");
    }
    const answers = await Promise.all(STATES.map(async (path) => {
      const body = JSON.stringify(await (await page.request.get(path)).json());
      return settled(JSON.parse(
        body.replace(/\d{4}-\d\d-\d\dT[\d:.]+(Z|\+00:00)/g, "time").replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, "id").replace(/"version":("[^"]*"|\d+)/g, '"version":0'),
      ));
    }));
    await page.close();
    return { words, answers };
  };
  const [a, b] = [await seen(1, "win"), await seen(5, "loss")];
  expect(JSON.stringify(a.answers)).toContain('"status":"sealed"'); // that a gamble exists is public
  expect(b).toEqual(a);
});
