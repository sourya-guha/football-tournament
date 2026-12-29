import { beforeAll, expect, it, vi } from "vitest";
import { authClient, AuthError, getUser, requireRole } from "@/lib/server/auth";
import { resetDb, sql } from "../helpers/db";
import { db } from "@/lib/server/db";
import { createUser, PASSWORD } from "../helpers/factories";

const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
    set: (name: string, value: string) => (value ? jar.set(name, value) : jar.delete(name)),
  }),
}));

beforeAll(resetDb);

it("reads the session from cookies and the role from the database", async () => {
  const user = await createUser("viewer");
  expect(await getUser()).toBeNull();
  await expect(requireRole("viewer")).rejects.toMatchObject({ code: "not_signed_in" });

  const { error } = await (await authClient()).auth.signInWithPassword({ email: user.email, password: PASSWORD });
  expect(error).toBeNull();
  expect(await getUser()).toEqual(user);
  await expect(requireRole("admin")).rejects.toBeInstanceOf(AuthError);
  await sql("update public.profiles set role = 'admin' where user_id = $1", [user.id]);
  expect(await requireRole("admin")).toMatchObject({ role: "admin" }); // same session, new role
  await expect(requireRole("captain")).rejects.toMatchObject({ code: "not_allowed" });

  // A new password shuts out a device at once, although its token stays valid for another hour.
  await db().auth.admin.updateUserById(user.id, { password: PASSWORD });
  expect((await (await authClient()).auth.getClaims()).data?.claims.sub).toBe(user.id);
  expect(await getUser()).toBeNull();
  await (await authClient()).auth.signInWithPassword({ email: user.email, password: PASSWORD });
  expect(await getUser()).toMatchObject({ role: "admin" });

  for (const [name, value] of jar) jar.set(name, value.slice(0, -12) + "AAAAAAAAAAAA"); // tampered
  expect(await getUser()).toBeNull();
});
