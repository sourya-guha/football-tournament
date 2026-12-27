import { publicAwards } from "@/lib/server/awards";
import { NO_CACHE, PUBLIC_CACHE } from "@/lib/server/cache-headers";

export const dynamic = "force-dynamic";

/** Announced awards only. Asked for by every open Awards page; Vercel's cache answers most of them. */
export async function GET() {
  try {
    return Response.json(await publicAwards(), { headers: PUBLIC_CACHE });
  } catch (e) {
    console.error(e instanceof Error ? e.message : "Could not load the awards");
    return Response.json({ error: "unavailable" }, { status: 503, headers: NO_CACHE });
  }
}
