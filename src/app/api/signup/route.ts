import { NO_CACHE } from "@/lib/server/cache-headers";
import { signUp } from "@/lib/server/signup";

/** Makes an account that works at once. A route and not a server action, because it is given a password. */
export async function POST(request: Request) {
  const from = request.headers.get("sec-fetch-site");
  if (from !== null && from !== "same-origin") return new Response(null, { status: 403, headers: NO_CACHE });
  const result = await signUp(await request.json().catch(() => null));
  return Response.json(result, { status: result.ok ? 200 : 400, headers: NO_CACHE });
}
