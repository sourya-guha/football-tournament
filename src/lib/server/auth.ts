import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Role } from "@/lib/types";
import { db, env } from "./db";
import { assertRole, type AppUser } from "./roles";

export { AuthError } from "./errors";
export { hasRole, type AppUser } from "./roles";

/** Signed in as the visitor. For login, logout and session checks only; it cannot read any table. */
export async function authClient() {
  const store = await cookies();
  return createServerClient(env("NEXT_PUBLIC_SUPABASE_URL"), env("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"), {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Server components cannot set cookies. Actions, route handlers and the proxy can.
        }
      },
    },
  });
}

/** The role comes from the database every time, never from the token, so changes apply at once. */
export async function loadUser(userId: string): Promise<AppUser | null> {
  const { data, error } = await db()
    .from("profiles").select("user_id, email, display_name, role, team_id").eq("user_id", userId).maybeSingle();
  if (error) throw new Error(`Could not load profile: ${error.message}`);
  if (!data) return null;
  return { id: data.user_id, email: data.email, displayName: data.display_name, role: data.role as Role, teamId: data.team_id };
}

export async function getUser(): Promise<AppUser | null> {
  const { data } = await (await authClient()).auth.getClaims();
  return data?.claims.sub ? loadUser(data.claims.sub) : null;
}

/** Throws AuthError. An admin passes wherever an organizer does. */
export async function requireRole(...roles: Role[]): Promise<AppUser> {
  const user = await getUser();
  assertRole(user, ...roles);
  return user;
}
