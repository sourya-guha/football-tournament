import { beforeAll, expect, it } from "vitest";
import * as adminApi from "@/lib/server/admin";
import { setPassword } from "@/lib/server/admin";
import type { AppUser } from "@/lib/server/roles";
import { resetDb, sql } from "../helpers/db";
import { anonClient, createUser, PASSWORD, signIn } from "../helpers/factories";

let admin: AppUser, viewer: AppUser;

beforeAll(async () => {
  await resetDb();
  [admin, viewer] = await Promise.all([createUser("admin"), createUser("viewer")]);
});

it("admins can't make accounts", () => {
  expect(Object.keys(adminApi)).not.toContain("createLogin");
});

it("only an admin sets a password, for an account that exists, and it is kept nowhere", async () => {
  for (const user of [null, viewer, { ...viewer, role: "captain" as const, teamId: 4 }]) {
    expect((await setPassword(user, { userId: admin.id, password: "football1" })).ok).toBe(false);
  }
  expect(await setPassword(admin, { userId: crypto.randomUUID(), password: "football1" })).toMatchObject({ code: "user_not_found" });
  expect(await setPassword(admin, { userId: viewer.id, password: "short" })).toMatchObject({ code: "invalid_input" });
});

it("a new password replaces the old one", async () => {
  expect(await setPassword(admin, { userId: viewer.id, password: "football2" })).toMatchObject({ ok: true });
  try {
    await expect(signIn(viewer.email)).rejects.toThrow();
    expect((await anonClient().auth.signInWithPassword({ email: viewer.email, password: "football2" })).error).toBeNull();
    const kept = JSON.stringify([
      await sql("select * from auth.users where id = $1", [viewer.id]), await sql("select * from public.profiles"), await sql("select * from public.audit_log"),
    ]);
    expect(kept).not.toContain("football2");
  } finally {
    await setPassword(admin, { userId: viewer.id, password: PASSWORD }); // other tests share this account
    await sql("update public.profiles set password_by_admin_at = null");
  }
});
