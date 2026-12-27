import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AuthError, requireRole, type AppUser } from "@/lib/server/auth";
import type { ErrorCode } from "@/lib/server/errors";

type Visitor = { status: "ok"; user: AppUser } | { status: "not_allowed" } | { status: "unavailable" };

/**
 * For console pages. Signed-out visitors go to the login page. `unavailable` means the role could not be
 * checked, for example because the database is unreachable: show nothing from the server, but let the
 * console load so an organizer still has the copy saved on their laptop.
 */
export async function checkOrganizer(path: string): Promise<Visitor> {
  await cookies(); // outside the try: Next.js throws here at build time to learn that the page is dynamic
  try {
    return { status: "ok", user: await requireRole("organizer") };
  } catch (e) {
    if (!(e instanceof AuthError)) {
      console.error(e instanceof Error ? e.message : "Could not check the role");
      return { status: "unavailable" };
    }
    if (e.code === "not_allowed") return { status: "not_allowed" };
  }
  redirect(`/login?next=${encodeURIComponent(path)}`);
}

/** The queue must tell "log in again" apart from "refused", so these are the only two with their own status. */
export const statusFor = (result: { ok: true } | { ok: false; code: ErrorCode }): number =>
  result.ok ? 200 : result.code === "not_signed_in" ? 401 : result.code === "not_allowed" ? 403 : 200;
