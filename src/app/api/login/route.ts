import { z } from "zod";
import { authClient } from "@/lib/server/auth";
import { NO_CACHE } from "@/lib/server/cache-headers";

const input = z.object({ email: z.string().max(254), password: z.string().max(200) });

/**
 * Password login by way of our own server, for phones whose network can't reach the login service: Indian providers have
 * blocked its address before. Browsers try it themselves first, because its limit on tries is per address.
 */
export async function POST(request: Request) {
  const from = request.headers.get("sec-fetch-site");
  if (from !== null && from !== "same-origin") return new Response(null, { status: 403, headers: NO_CACHE });
  const given = input.safeParse(await request.json().catch(() => null));
  if (!given.success) return Response.json({ code: "invalid_credentials" }, { status: 400, headers: NO_CACHE });
  const { error } = await (await authClient()).auth.signInWithPassword(given.data);
  return Response.json({ code: error ? (error.code ?? "unavailable") : null }, { status: error ? 400 : 200, headers: NO_CACHE });
}
