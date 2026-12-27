import "server-only";
import { redirect } from "next/navigation";
import type { Account } from "@/components/shell";
import { getUser, type AppUser } from "@/lib/server/auth";

/** For admin pages. Sends everyone else to log in, or to their account. */
export async function requireAdmin(path: string): Promise<{ user: AppUser; account: Account }> {
  const user = await getUser();
  if (!user) redirect(`/login?next=${path}`);
  if (user.role !== "admin") redirect("/login");
  return { user, account: { name: user.displayName || user.email, role: user.role } };
}
