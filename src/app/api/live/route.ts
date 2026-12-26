import { getSnapshot } from "@/lib/server/snapshot";

export const dynamic = "force-dynamic";

/** Polled by every viewer. Vercel's cache answers most requests, so the database sees very few. */
export async function GET() {
  try {
    return Response.json(await getSnapshot(), {
      headers: {
        "Cache-Control": "public, max-age=0, must-revalidate",
        "Vercel-CDN-Cache-Control": "max-age=2, stale-while-revalidate=3",
      },
    });
  } catch (e) {
    console.error(e instanceof Error ? e.message : "Could not build the live snapshot");
    return Response.json({ error: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
