import { afterEach, beforeAll, expect, it } from "vitest";
import { createLogin, setPassword, setRole } from "@/lib/server/admin";
import { db } from "@/lib/server/db";
import type { AppUser } from "@/lib/server/roles";
import { resetDb, sql } from "../helpers/db";
import { anonClient, createUser, PASSWORD, signIn } from "../helpers/factories";

let admin: AppUser, viewer: AppUser;
const made: string[] = [];
const email = () => `made-${Date.now()}-${made.length}@test.local`;
const login = (over: Partial<Parameters<typeof createLogin>[1]> = {}) => ({ name: "Dipto Ghosh", email: email(), password: "football1", ...over });

beforeAll(async () => {
  await resetDb();
  [admin, viewer] = await Promise.all([createUser("admin"), createUser("viewer")]);
});
afterEach(async () => {
  for (const id of made.splice(0)) await db().auth.admin.deleteUser(id);
});

it("an admin's email and password work at once, without any email", async () => {
  const input = login({ email: ` MADE-${Date.now()}@Test.local `, role: "captain", teamId: 4 });
  const result = await createLogin(admin, input);
  if (!result.ok) throw new Error(result.error);
  made.push(result.data.id);
  const address = input.email.trim().toLowerCase();
  expect(result.data).toMatchObject({ email: address, displayName: "Dipto Ghosh", role: "captain", teamId: 4 });
  const { data, error } = await anonClient().auth.signInWithPassword({ email: address, password: "football1" });
  expect(error).toBeNull();
  expect(data.user?.id).toBe(result.data.id);
  // Neither the tables nor the log keep the password as it was typed.
  const kept = JSON.stringify([
    await sql("select * from auth.users where id = $1", [result.data.id]), await sql("select * from public.profiles"), await sql("select * from public.audit_log"),
  ]);
  expect(kept).not.toContain("football1");
  expect(await sql("select action from public.audit_log order by id")).toEqual([{ action: "create_login" }, { action: "set_role" }]);
});

it("leaves nothing behind when the role can't be given, so the same email works next time", async () => {
  await setRole(admin, { userId: viewer.id, role: "captain", teamId: 5 });
  const input = login({ role: "captain", teamId: 5 });
  expect(await createLogin(admin, input)).toMatchObject({ code: "team_has_captain" });
  expect(await sql("select 1 from public.profiles where email = $1", [input.email])).toEqual([]);
  expect(await createLogin(admin, { ...input, teamId: null })).toMatchObject({ code: "captain_needs_team" });
  const again = await createLogin(admin, { ...input, role: "viewer" });
  expect(again).toMatchObject({ ok: true, data: { role: "viewer", teamId: null } });
  if (again.ok) made.push(again.data.id);
  await setRole(admin, { userId: viewer.id, role: "viewer" });
});

it("refuses a taken email, a short password and everyone but admins", async () => {
  expect(await createLogin(admin, login({ email: viewer.email }))).toMatchObject({ code: "email_taken" });
  for (const bad of [{ password: "short" }, { email: "nobody" }, { name: " " }]) expect(await createLogin(admin, login(bad))).toMatchObject({ code: "invalid_input" });
  for (const user of [null, viewer, { ...viewer, role: "captain" as const, teamId: 4 }]) {
    expect((await createLogin(user, login())).ok).toBe(false);
    expect((await setPassword(user, { userId: admin.id, password: "football1" })).ok).toBe(false);
  }
  expect(await setPassword(admin, { userId: crypto.randomUUID(), password: "football1" })).toMatchObject({ code: "user_not_found" });
});

it("a new password replaces the old one", async () => {
  expect(await setPassword(admin, { userId: viewer.id, password: "football2" })).toMatchObject({ ok: true });
  try {
    await expect(signIn(viewer.email)).rejects.toThrow();
    expect((await anonClient().auth.signInWithPassword({ email: viewer.email, password: "football2" })).error).toBeNull();
  } finally {
    await setPassword(admin, { userId: viewer.id, password: PASSWORD }); // other tests share this account
    await sql("update public.profiles set password_by_admin_at = null");
  }
});
