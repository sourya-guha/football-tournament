import { afterEach, beforeAll, expect, it } from "vitest";
import { listUsers } from "@/lib/server/admin";
import { db } from "@/lib/server/db";
import type { AppUser } from "@/lib/server/roles";
import { emailProved, signUp } from "@/lib/server/signup";
import { resetDb, sql } from "../helpers/db";
import { anonClient, createUser } from "../helpers/factories";

let admin: AppUser;
const email = `self-${Date.now()}@test.local`;
const given = { name: "Mehraj", email, password: "football1" };
const logIn = (password: string) => anonClient().auth.signInWithPassword({ email, password });
const idOf = async () => (await sql<{ user_id: string }>("select user_id from public.profiles where email = $1", [email]))[0]!.user_id;

beforeAll(async () => {
  await resetDb();
  admin = await createUser("admin");
});
afterEach(async () => {
  for (const { user_id } of await sql<{ user_id: string }>("select user_id from public.profiles where email = $1", [email])) await db().auth.admin.deleteUser(user_id);
  await sql("update public.profiles set email_unchecked = false");
});

it("anyone can make an account that works at once, only as a viewer, marked for the admins", async () => {
  expect(await signUp({ ...given, email: ` ${email.toUpperCase()} `, role: "admin", teamId: 4 })).toEqual({ ok: true, data: undefined });
  expect((await logIn("football1")).error).toBeNull();
  const people = await listUsers(admin);
  expect(people.ok && people.data.find((p) => p.email === email)).toMatchObject({ displayName: "Mehraj", role: "viewer", teamId: null, emailUnchecked: true });
  expect(people.ok && people.data.find((p) => p.id === admin.id)).toMatchObject({ emailUnchecked: false });
});

it("never touches an account that exists, and refuses nonsense", async () => {
  await signUp(given);
  expect(await signUp({ ...given, password: "another-one" })).toMatchObject({ code: "account_exists" });
  expect((await logIn("another-one")).error).not.toBeNull();
  for (const bad of [null, {}, { ...given, password: "short" }, { ...given, email: "x" }, { ...given, name: " " }]) expect(await signUp(bad)).toMatchObject({ code: "invalid_input" });
});

it("when Google proves who owns the email, a password someone typed before stops working", async () => {
  await signUp(given);
  await emailProved(await idOf());
  expect((await logIn("football1")).error).not.toBeNull();
  expect(await sql("select email_unchecked from public.profiles where email = $1", [email])).toEqual([{ email_unchecked: false }]);
});

it("stops after 200 new accounts in an hour", async () => {
  const batch = Array.from({ length: 200 }, () => crypto.randomUUID());
  await sql("insert into auth.users (id, email) select u, u || '@flood.local' from unnest($1::uuid[]) u", [batch]);
  await sql("update public.profiles set email_unchecked = true, created_at = now() where user_id = any($1)", [batch]);
  try {
    expect(await signUp(given)).toMatchObject({ code: "too_many_accounts" });
  } finally {
    await sql("delete from auth.users where id = any($1)", [batch]);
  }
});
