import type { NextRequest } from "next/server";
import { getUser } from "@/lib/server/auth";
import { makeBackup, makeScoresFile } from "@/lib/server/knockouts";

export async function GET(request: NextRequest) {
  const user = await getUser();
  const full = request.nextUrl.searchParams.get("kind") === "backup";
  const result = full ? await makeBackup(user) : await makeScoresFile(user);
  if (!result.ok) {
    const status = result.code === "not_signed_in" ? 401 : result.code === "not_allowed" ? 403 : 500;
    return new Response(result.error, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
  const stamp = new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 16).replace(/[T:]/g, "-"); // Indian time
  const name = full ? `bbc-backup-${stamp}.json` : `bbc-scores-${stamp}.csv`;
  return new Response(typeof result.data === "string" ? result.data : JSON.stringify(result.data), {
    headers: {
      "Content-Type": full ? "application/json" : "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
