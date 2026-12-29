import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";
import { listAudit, listUsers, setRole } from "@/lib/server/admin";
import { recordEvent, voidEvent } from "@/lib/server/events";
import { myGamble, openGambles, saveGamble } from "@/lib/server/gambles";
import { confirmBracket, recordToss, setLineup, startMatch } from "@/lib/server/matches";
import { savePlayer } from "@/lib/server/players";
import type { AppUser } from "@/lib/server/roles";
import type { Role } from "@/lib/types";
import { assertLocal, resetDb, sql } from "../helpers/db";
import { anonClient, createSquads, createUser, signIn } from "../helpers/factories";

const ID = "00000000-0000-4000-8000-000000000001";
let viewer: AppUser, captain: AppUser, admin: AppUser;
const clients = {} as Record<"anon" | Role, SupabaseClient>;

beforeAll(async () => {
  await resetDb();
  [viewer, captain, admin] = [await createUser("viewer"), await createUser("captain", 4), await createUser("admin")];
  await createSquads([4], 2);
  await sql(`insert into public.gambles (match_id, team_id, ciphertext, salt, iv, commitment) values (1, 4, 'x', 'x', 'x', 'x')`);
  clients.anon = anonClient();
  for (const u of [viewer, captain, admin]) clients[u.role] = await signIn(u.email);
});

describe.each(["anon", "viewer", "captain", "admin"] as const)("%s talking to the database directly", (who) => {
  it("cannot read or write any table", async () => {
    const tables = await sql<{ name: string; col: string }>(
      `select c.relname as name, (select attname from pg_attribute where attrelid = c.oid and attnum = 2) as col
       from pg_class c where relnamespace = 'public'::regnamespace and relkind in ('r', 'v', 'm', 'p')`);
    expect(tables.length).toBeGreaterThanOrEqual(10);
    for (const { name, col } of tables) {
      const table = () => clients[who].from(name);
      const results = await Promise.all([
        table().select("*"), table().insert({}), table().update({ [col]: null }).not(col, "is", null), table().delete().not(col, "is", null),
      ]);
      for (const { error, data } of results) {
        expect(error?.code, name).toBe("42501"); // permission denied
        expect(data).toBeNull();
      }
    }
  });

  it("cannot call any function", async () => {
    const functions = await sql<{ name: string; args: string[] | null; roles: boolean }>(
      `select proname as name, proargnames as args,
         has_function_privilege('anon', oid, 'execute') or has_function_privilege('authenticated', oid, 'execute') as roles
       from pg_proc where pronamespace in ('public'::regnamespace, 'private'::regnamespace)`);
    expect(functions.length).toBeGreaterThan(20);
    expect(functions.filter((f) => f.roles)).toEqual([]);
    const calls = [
      clients[who].rpc("start_match", { p_match: 1, p_expected_version: 0, p_actor: admin.id }),
      clients[who].rpc("set_role", { p_target: viewer.id, p_role: "admin", p_team: null, p_actor: admin.id }),
    ];
    for (const { error } of await Promise.all(calls)) expect(error?.code).toBe("42501");
  });

  it("cannot upload or list photos", async () => {
    const photos = clients[who].storage.from("photos");
    expect((await photos.upload("4/x.png", new Blob(["x"]), { contentType: "image/png" })).error).toBeTruthy();
    expect((await photos.list("4")).data ?? []).toEqual([]);
  });
});

it("every function fixes its search path", async () => {
  expect(await sql(
    `select proname from pg_proc where pronamespace in ('public'::regnamespace, 'private'::regnamespace)
     and not coalesce('search_path=""' = any (proconfig), false)`)).toEqual([]);
});

describe("server functions check the role", () => {
  const code = async (p: Promise<{ ok: boolean; code?: string }>) => (await p).code;
  const event = { id: ID, matchId: 1, teamId: 4, type: "goal", half: 1, clockMs: 0, occurredAt: "2027-01-01T04:00:00Z" } as const;

  it("refuses match control to visitors, viewers and captains", async () => {
    for (const user of [null, viewer, captain]) {
      const expected = user ? "not_allowed" : "not_signed_in";
      const calls = [
        startMatch(user, { matchId: 1, expectedVersion: 0 }), recordEvent(user, event), voidEvent(user, { id: ID }),
        setLineup(user, { matchId: 1, teamId: 4, starters: [], keeperId: null }), recordToss(user, { winningOrder: [1, 2] }),
        confirmBracket(user, { order: [1, 2, 3, 4] }), listAudit(user), openGambles(user, { matchId: 1 }),
      ];
      for (const call of calls) expect(await code(call)).toBe(expected);
    }
  });

  it("keeps role changes for admins and gambles for captains", async () => {
    for (const user of [viewer, captain]) {
      expect(await code(setRole(user, { userId: user.id, role: "admin" }))).toBe("not_allowed");
      expect(await code(listUsers(user))).toBe("not_allowed");
    }
    for (const user of [viewer, admin]) {
      expect(await code(saveGamble(user, { matchId: 1, pick: "win" }))).toBe("not_allowed");
      expect(await code(myGamble(user))).toBe("not_allowed");
    }
    expect(await code(savePlayer(viewer, { teamId: 4, name: "X", jerseyNo: 9, position: "GK" }))).toBe("not_allowed");
  });

  it("the database checks again, so a stale or forged role does not help", async () => {
    const forged: AppUser = { ...viewer, role: "admin" };
    expect(await code(startMatch(forged, { matchId: 1, expectedVersion: 0 }))).toBe("not_allowed");
    expect(await code(setRole(forged, { userId: viewer.id, role: "admin" }))).toBe("not_allowed");
    expect(await code(recordToss(forged, { winningOrder: [1, 2] }))).toBe("not_allowed");
  });
});

describe("accounts", () => {
  it("start as viewers, whatever the sign-up claims", async () => {
    const email = `new-${Date.now()}@test.local`;
    const { data, error } = await anonClient().auth.signUp({
      email, password: "test-password-1", options: { data: { full_name: "New Person", role: "admin", team_id: 4 } } });
    expect(error).toBeNull();
    const account = () => sql("select email, display_name, role, team_id, email_unchecked from public.profiles where user_id = $1", [data.user!.id]);
    expect(await account()).toEqual([{ email, display_name: "New Person", role: "viewer", team_id: null, email_unchecked: true }]);
    await sql("delete from auth.users where id = $1", [data.user!.id]);
    expect(await account()).toEqual([]);
  });

  it("lets an admin assign roles and logs it", async () => {
    const target = { userId: viewer.id };
    expect(await setRole(admin, { ...target, role: "captain" })).toMatchObject({ code: "captain_needs_team" });
    expect(await setRole(admin, { ...target, role: "captain", teamId: 4 })).toMatchObject({ code: "team_has_captain" });
    expect(await setRole(admin, { ...target, role: "captain", teamId: 5 })).toMatchObject({ ok: true, data: { role: "captain", teamId: 5 } });
    expect(await setRole(admin, { ...target, role: "viewer", teamId: 5 })).toMatchObject({ ok: true, data: { role: "viewer", teamId: null } });
    expect(await setRole(admin, { userId: admin.id, role: "viewer" })).toMatchObject({ code: "last_admin" });
    // The organizer role is gone, from the site and from the database.
    expect(await setRole(admin, { ...target, role: "organizer" as Role })).toMatchObject({ code: "invalid_input" });
    await expect(sql("update public.profiles set role = 'organizer' where user_id = $1", [viewer.id])).rejects.toThrow("no_organizers");
    const log = await listAudit(admin, { limit: 2 });
    expect(log).toMatchObject({ ok: true, data: [
      { action: "set_role", actorId: admin.id, before: { role: "captain", team_id: 5 }, after: { role: "viewer" } }, { action: "set_role" }] });
  });
});

it("test helpers refuse any database that is not the local one", () => {
  const api = "http://127.0.0.1:54321";
  const local = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
  expect(() => assertLocal(local, api)).not.toThrow();
  expect(() => assertLocal("postgresql://u:p@db.example.supabase.co:54322/postgres", api)).toThrow("Refusing");
  expect(() => assertLocal("postgresql://u:p@127.0.0.1:5432/postgres", api)).toThrow("Refusing");
  expect(() => assertLocal(`${local}?host=db.example.com`, api)).toThrow("Refusing");
  expect(() => assertLocal(local, "https://example.supabase.co")).toThrow("Refusing");
});
