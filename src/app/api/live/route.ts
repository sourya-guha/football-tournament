import { NO_CACHE, PUBLIC_CACHE } from "@/lib/server/cache-headers";
import { getSnapshot, getSnapshotSince } from "@/lib/server/snapshot";

export const dynamic = "force-dynamic";

/**
 * What every viewer sees. Vercel's cache answers most requests, so the database sees very few.
 * `?v=` asks for data at least as new as that version. The cache keeps each version apart, and an answer is
 * only ever stored under a version it has reached.
 */
export async function GET(request: Request) {
  const v = new URL(request.url).searchParams.get("v");
  if (v !== null && !/^[1-9]\d{0,14}$/.test(v)) return Response.json({ error: "bad_version" }, { status: 400, headers: NO_CACHE });
  try {
    const snapshot = v === null ? await getSnapshot() : await getSnapshotSince(Number(v));
    // Storing anything here would hand out old data once the version really gets this far.
    if (!snapshot) return Response.json({ error: "not_yet" }, { status: 409, headers: NO_CACHE });
    return Response.json(snapshot, { headers: PUBLIC_CACHE });
  } catch (e) {
    console.error(e instanceof Error ? e.message : "Could not build the live snapshot");
    return Response.json({ error: "unavailable" }, { status: 503, headers: NO_CACHE });
  }
}
