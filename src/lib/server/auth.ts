import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Role } from "@/lib/types";
import { env, rpc } from "./db";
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

interface AccountRow { user_id: string; email: string; display_name: string; role: Role; team_id: number | null }

/**
 * The role comes from the database every time, never from the token, so changes apply at once. So does whether the session
 * still exists: a token outlives it by up to an hour, and a new password must shut out other devices at once.
 */
export async function getUser(): Promise<AppUser | null> {
  const { data } = await (await authClient()).auth.getClaims();
  const { sub, session_id: session } = data?.claims ?? {};
  if (!sub || !session) return null;
  const [row] = await rpc<AccountRow[]>("session_account", { p_user: sub, p_session: session });
  return row ? { id: row.user_id, email: row.email, displayName: row.display_name, role: row.role, teamId: row.team_id } : null;
}

/** Throws AuthError. */
export async function requireRole(...roles: Role[]): Promise<AppUser> {
  const user = await getUser();
  assertRole(user, ...roles);
  return user;
}
