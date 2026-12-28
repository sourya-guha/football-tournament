import { publicGallery } from "@/lib/server/gallery";
import { NO_CACHE, PUBLIC_CACHE } from "@/lib/server/cache-headers";

export const dynamic = "force-dynamic";

/** Asked for by every open Gallery page; Vercel's cache answers most of them. */
export async function GET() {
  try {
    return Response.json(await publicGallery(), { headers: PUBLIC_CACHE });
  } catch (e) {
    console.error(e instanceof Error ? e.message : "Could not load the gallery");
    return Response.json({ error: "unavailable" }, { status: 503, headers: NO_CACHE });
  }
}
