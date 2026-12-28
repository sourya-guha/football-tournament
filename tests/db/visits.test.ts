import { randomUUID } from "node:crypto";
import { beforeEach, expect, it } from "vitest";
import { loadListState } from "@/app/console/load";
import { loadTournament } from "@/lib/server/data";
import type { AppUser } from "@/lib/server/roles";
import { buildSnapshot } from "@/lib/server/snapshot";
import { makeBackup } from "@/lib/server/knockouts";
import { captainChecks, noteCaptainVisit, recordVisit, siteHealth, visitSummary } from "@/lib/server/visits";
import { resetDb, sql } from "../helpers/db";
import { createSquads, createUser, placeGamble, playMatch } from "../helpers/factories";

let viewer: AppUser, captain: AppUser, admin: AppUser;
beforeEach(async () => {
  await resetDb();
  [viewer, captain, admin] = [await createUser("viewer"), await createUser("captain", 4), await createUser("admin")];
  await createSquads([4]);
});

it("counts people once and pages every time", async () => {
  const [a, b] = [randomUUID(), randomUUID()];
  for (const [visitor, path] of [[a, "/"], [a, "/table"], [a, null], [b, "/"]] as const) {
    expect(await recordVisit({ visitor, phone: visitor === a, path })).toEqual({ ok: true, data: undefined });
  }
  await sql("update public.site_visitors set last_seen = now() - interval '3 minutes' where id = $1", [b]);
  expect(await visitSummary(admin)).toEqual({
    ok: true, data: { watchingNow: 1, visitors: 2, phones: 1, pages: [{ path: "/", views: 2 }, { path: "/table", views: 1 }] } });
});

it("refuses anything that isn't one of our pages", async () => {
  const visitor = randomUUID();
  for (const path of ["/admin", "/matches/14", "/teams/7", "https://example.com", "/table?x=1", "//table"]) {
    expect(await recordVisit({ visitor, phone: true, path }), path).toMatchObject({ code: "invalid_input" });
  }
  expect(await recordVisit(null)).toMatchObject({ code: "invalid_input" });
  expect(await recordVisit({ visitor, phone: true, path: "/", email: "x" })).toMatchObject({ code: "invalid_input" });
  await recordVisit({ visitor, phone: true, path: `/players/${randomUUID()}` }); // nobody
  expect(await sql("select * from public.page_counts")).toEqual([]);
});

it("shows how a gamble stands, and never which match it is on", async () => {
  const state = async () => {
    const all = buildSnapshot(await loadTournament(), Date.now()).gambles;
    expect(JSON.stringify(all)).not.toMatch(/match/i);
    const admins = (await loadListState(admin)).gambles;
    // Admins see the pick from half time on, to announce it. Everyone else gets the rest.
    expect(admins.map((g, i) => ({ ...g, pick: all[i]!.pick }))).toEqual(all);
    return { ...all.find((g) => g.teamId === 4)!, adminPick: admins.find((g) => g.teamId === 4)!.pick };
  };
  const none = { teamId: 4, status: "not_gambled", pick: null, result: null, adminPick: null };
  expect(await state()).toEqual(none);
  await placeGamble(1, 4, "win");
  expect(await state()).toEqual({ ...none, status: "sealed" });

  await createSquads([5]);
  await playMatch(1, "first_half", admin, { home: 1 });
  expect(await state()).toEqual({ ...none, status: "sealed" });
  const step = (fn: string) => sql(`select public.${fn}(1::smallint, (select version from public.matches where id = 1), $1)`, [admin.id]);
  await step("end_first_half");
  expect(await state()).toEqual({ ...none, status: "sealed" });
  await step("start_second_half");
  expect(await state()).toEqual({ ...none, status: "opened", adminPick: "win" });
  await step("end_second_half");
  expect(await state()).toEqual({ ...none, status: "opened", pick: "win", adminPick: "win", result: "correct" });
  await sql("update public.gambles set voided_at = now()");
  expect(await state()).toEqual(none);
});

it("shows admins how ready each captain is", async () => {
  const tournament = await loadTournament();
  await noteCaptainVisit(captain);
  const checks = await captainChecks(admin, tournament);
  if (!checks.ok) throw new Error(checks.error);
  expect(checks.data).toHaveLength(6);
  expect(checks.data.find((c) => c.team.id === 4)).toMatchObject({
    captain: { name: "captain4", lastSeenAt: expect.any(String) }, players: 8, hasKeeper: true, photos: 0, gamble: { status: "not_gambled" } });
  expect(checks.data.find((c) => c.team.id === 5)).toMatchObject({ captain: null, players: 0, hasKeeper: false });
  for (const user of [null, viewer, captain]) {
    expect((await captainChecks(user, tournament)).ok).toBe(false);
    expect((await visitSummary(user)).ok).toBe(false);
  }
});

it("says when the last backup was saved, and what has finished since", async () => {
  const health = async () => {
    const result = await siteHealth(admin, await loadTournament());
    if (!result.ok) throw new Error(result.error);
    return result.data;
  };
  expect(await health()).toMatchObject({ lastBackupAt: null, finishedSinceBackup: 0, lastEventAt: null });
  await createSquads([5]);
  await playMatch(1, "finished", admin, { home: 1 });
  expect(await health()).toMatchObject({ lastBackupAt: null, finishedSinceBackup: 1, lastEventAt: expect.any(String) });
  expect((await makeBackup(admin)).ok).toBe(true);
  expect(await health()).toMatchObject({ lastBackupAt: expect.any(String), finishedSinceBackup: 0 });
  for (const user of [null, viewer, captain]) expect((await siteHealth(user, await loadTournament())).ok).toBe(false);
});
