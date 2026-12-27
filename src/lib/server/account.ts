import "server-only";
import { cookies } from "next/headers";
import type { Account } from "@/components/shell";
import { getUser } from "./auth";

/** Who to show in the header of a public page. Never stops the page from loading. */
export async function headerAccount(): Promise<Account | null> {
  // Most viewers never log in, so the login service is left alone for them.
  if (!(await cookies()).getAll().some((c) => c.name.startsWith("sb-"))) return null;
  try {
    const user = await getUser();
    return user && { name: user.displayName || user.email, role: user.role };
  } catch (e) {
    console.error(e instanceof Error ? e.message : "Could not load the account");
    return null;
  }
}
