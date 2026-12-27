import { NO_CACHE } from "@/lib/server/cache-headers";
import { recordVisit } from "@/lib/server/visits";

/** Counts a visit. Public, so it takes nothing but a random number, phone or laptop, and one of our own pages. */
export async function POST(request: Request) {
  const from = request.headers.get("sec-fetch-site");
  if (from !== null && from !== "same-origin") return new Response(null, { status: 403, headers: NO_CACHE });
  const result = await recordVisit(await request.json().catch(() => null));
  return new Response(null, { status: result.ok ? 204 : result.code === "invalid_input" ? 400 : 503, headers: NO_CACHE });
}
