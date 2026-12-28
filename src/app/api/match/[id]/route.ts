import { NO_CACHE, PUBLIC_CACHE } from "@/lib/server/cache-headers";
import { buildMatchDetail, parseSmallId } from "@/lib/server/match-detail";
import { publicTournamentSince } from "@/lib/server/snapshot";

export const dynamic = "force-dynamic";

/**
 * Events, line-ups and squads of one match. Open match pages ask for this with every change. `?v=` works as in /api/live:
 * the answer is at least as new as that version, and the cache keeps each version apart.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseSmallId((await params).id);
  const v = new URL(request.url).searchParams.get("v");
  if (v !== null && !/^[1-9]\d{0,14}$/.test(v)) return Response.json({ error: "bad_version" }, { status: 400, headers: NO_CACHE });
  try {
    const found = id === null ? undefined : await publicTournamentSince(v === null ? null : Number(v));
    if (found === null) return Response.json({ error: "not_yet" }, { status: 409, headers: NO_CACHE });
    const detail = id !== null && found ? buildMatchDetail(found.data, id, Date.now()) : null;
    if (!detail) return Response.json({ error: "not_found" }, { status: 404, headers: NO_CACHE });
    return Response.json({ ...detail, version: found?.version ?? undefined }, { headers: PUBLIC_CACHE });
  } catch (e) {
    console.error(e instanceof Error ? e.message : "Could not build the match details");
    return Response.json({ error: "unavailable" }, { status: 503, headers: NO_CACHE });
  }
}
