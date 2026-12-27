import { NO_CACHE, PUBLIC_CACHE } from "@/lib/server/cache-headers";
import { getSnapshot } from "@/lib/server/snapshot";

export const dynamic = "force-dynamic";

/** Polled by every viewer. Vercel's cache answers most requests, so the database sees very few. */
export async function GET() {
  try {
    return Response.json(await getSnapshot(), { headers: PUBLIC_CACHE });
  } catch (e) {
    console.error(e instanceof Error ? e.message : "Could not build the live snapshot");
    return Response.json({ error: "unavailable" }, { status: 503, headers: NO_CACHE });
  }
}
