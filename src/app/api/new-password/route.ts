import { authClient } from "@/lib/server/auth";
import { NO_CACHE } from "@/lib/server/cache-headers";
import { openLink } from "@/lib/server/mail-links";

/**
 * Uses a mailed link to choose a password, and logs the person in. Only a press of the button gets here: mail scanners
 * open links by themselves and must not use them up. A route and not a server action, because it is given a password.
 */
export async function POST(request: Request) {
  const from = request.headers.get("sec-fetch-site");
  if (from !== null && from !== "same-origin") return new Response(null, { status: 403, headers: NO_CACHE });
  const given = (await request.json().catch(() => null)) as { password?: unknown } | null;
  const result = await openLink(given);
  if (!result.ok) return Response.json(result, { status: 400, headers: NO_CACHE });
  const { error } = await (await authClient()).auth.signInWithPassword({ email: result.data.email, password: String(given?.password) });
  // The password is saved either way. Someone who isn't in yet sees the login page.
  if (error) console.error(`Could not log in after a new password: ${error.code ?? "no answer"}`);
  return Response.json({ ok: true }, { headers: NO_CACHE });
}
