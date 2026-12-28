import { beforeEach, expect, it } from "vitest";
import { posterHiddenNow, setPosterHidden } from "@/lib/server/posters";
import type { AppUser } from "@/lib/server/roles";
import { loadTournament } from "@/lib/server/data";
import { resetDb, sql } from "../helpers/db";
import { anonClient, createUser, signIn } from "../helpers/factories";

let admin: AppUser, captain: AppUser, viewer: AppUser;

beforeEach(async () => {
  await resetDb();
  [admin, captain, viewer] = await Promise.all([createUser("admin"), createUser("captain", 5), createUser("viewer")]);
});

const hiddenTeams = async () => (await sql<{ id: number }>("select id from public.teams where poster_hidden order by id")).map((r) => r.id);
const log = () => sql("select actor, action, target, before, after from public.audit_log order by id");
const version = async () => Number((await sql<{ version: string }>("select version from public.live_version"))[0]!.version);

it("an admin hides and shows a poster, and both are logged", async () => {
  const before = await version();
  expect(await setPosterHidden(admin, { teamId: 5, hidden: true })).toEqual({ ok: true, data: undefined });
  expect(await hiddenTeams()).toEqual([5]);
  expect(await posterHiddenNow(5)).toBe(true);
  expect(await posterHiddenNow(4)).toBe(false);
  expect((await loadTournament()).teams.filter((t) => t.posterHidden).map((t) => t.id)).toEqual([5]);
  expect(await version()).toBe(before + 1); // open phones hear about it

  expect(await setPosterHidden(admin, { teamId: 5, hidden: false })).toMatchObject({ ok: true });
  expect(await hiddenTeams()).toEqual([]);
  expect(await log()).toEqual([
    { actor: admin.id, action: "hide_poster", target: "team:5", before: { poster_hidden: false }, after: { poster_hidden: true } },
    { actor: admin.id, action: "show_poster", target: "team:5", before: { poster_hidden: true }, after: { poster_hidden: false } },
  ]);
});

it("logs nothing when two admins ask for the same thing", async () => {
  await Promise.all([1, 2, 3].map(() => setPosterHidden(admin, { teamId: 2, hidden: true })));
  expect(await hiddenTeams()).toEqual([2]);
  expect(await log()).toHaveLength(1);
});

it("refuses everyone else, the team's own captain included", async () => {
  for (const [user, code] of [[null, "not_signed_in"], [viewer, "not_allowed"], [captain, "not_allowed"]] as const) {
    expect(await setPosterHidden(user, { teamId: 5, hidden: true })).toMatchObject({ ok: false, code });
  }
  // The database checks for itself, and browsers can't call it at all.
  await expect(sql("select public.set_poster_hidden(5::smallint, true, $1)", [captain.id])).rejects.toThrow("not_allowed");
  await expect(sql("select public.set_poster_hidden(5::smallint, true, null)")).rejects.toThrow("not_allowed");
  for (const client of [anonClient(), await signIn(admin.email)]) {
    const { error } = await client.rpc("set_poster_hidden", { p_team: 5, p_hidden: true, p_actor: admin.id });
    expect(error?.code).toBe("42501");
  }
  expect(await hiddenTeams()).toEqual([]);
  expect(await log()).toEqual([]);
});

it("refuses a team or a choice that doesn't exist", async () => {
  for (const input of [{ teamId: 7, hidden: true }, { teamId: 5, hidden: "yes" }, { teamId: 5 }]) {
    expect(await setPosterHidden(admin, input as never)).toMatchObject({ ok: false, code: "invalid_input" });
  }
  await expect(sql("select public.set_poster_hidden(9::smallint, true, $1)", [admin.id])).rejects.toThrow("invalid_input");
  await expect(sql("select public.set_poster_hidden(5::smallint, null, $1)", [admin.id])).rejects.toThrow("invalid_input");
});
