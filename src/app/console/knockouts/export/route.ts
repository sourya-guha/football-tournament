import type { NextRequest } from "next/server";
import { getUser } from "@/lib/server/auth";
import { readBackup } from "@/lib/server/backups";
import { makeBackup, makeScoresFile } from "@/lib/server/knockouts";

const STATUS: Record<string, number> = { not_signed_in: 401, not_allowed: 403, invalid_input: 400, backup_not_found: 404 };

/** `?saved=<name>` gives a backup the site made by itself, `?kind=backup` makes one now, and anything else gives the scores. */
export async function GET(request: NextRequest) {
  const user = await getUser();
  const saved = request.nextUrl.searchParams.get("saved");
  const full = saved !== null || request.nextUrl.searchParams.get("kind") === "backup";
  const result = saved !== null ? await readBackup(user, saved) : full ? await makeBackup(user) : await makeScoresFile(user);
  if (!result.ok) {
    return new Response(result.error, { status: STATUS[result.code] ?? 500, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
  const stamp = new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 16).replace(/[T:]/g, "-"); // Indian time
  // A saved name reached this line, so it has only letters, digits and dashes.
  const name = saved ?? (full ? `bbc-backup-${stamp}.json` : `bbc-scores-${stamp}.csv`);
  return new Response(typeof result.data === "string" ? result.data : JSON.stringify(result.data), {
    headers: {
      "Content-Type": full ? "application/json" : "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
