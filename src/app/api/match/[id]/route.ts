import { NO_CACHE, PUBLIC_CACHE } from "@/lib/server/cache-headers";
import { buildMatchDetail, parseSmallId } from "@/lib/server/match-detail";
import { loadPublicTournament } from "@/lib/server/snapshot";

export const dynamic = "force-dynamic";

/** Events, line-ups and squads of one match. Open match pages poll this while the match is live. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseSmallId((await params).id);
  try {
    const detail = id === null ? null : buildMatchDetail(await loadPublicTournament(), id, Date.now());
    if (!detail) return Response.json({ error: "not_found" }, { status: 404, headers: NO_CACHE });
    return Response.json(detail, { headers: PUBLIC_CACHE });
  } catch (e) {
    console.error(e instanceof Error ? e.message : "Could not build the match details");
    return Response.json({ error: "unavailable" }, { status: 503, headers: NO_CACHE });
  }
}
