import { after, type NextRequest } from "next/server";
import { z } from "zod";
import type { SyncResult } from "@/components/console/types";
import { requireRole } from "@/lib/server/auth";
import { backUpIfDue } from "@/lib/server/backups";
import { AppError, attempt, type ServerResult } from "@/lib/server/errors";
import { editEvent, recordEvent, restoreEvent, voidEvent } from "@/lib/server/events";
import { matchId, uuid } from "@/lib/server/inputs";
import { endFirstHalf, endGolden, endSecondHalf, finishShootout, setStoppage, startGolden, startSecondHalf } from "@/lib/server/matches";
import type { Match, MatchEvent } from "@/lib/types";
import { statusFor } from "../guard";

const itemInput = z.object({
  id: uuid,
  matchId,
  kind: z.enum(["record_event", "edit_event", "void_event", "restore_event", "end_first_half", "start_second_half",
    "end_second_half", "start_golden", "end_golden", "finish_shootout", "set_stoppage"]),
  payload: z.record(z.string(), z.unknown()),
});

const asEvent = (r: ServerResult<MatchEvent>): SyncResult => (r.ok ? { ok: true, data: { event: r.data } } : r);
const asMatch = (r: ServerResult<Match>): SyncResult => (r.ok ? { ok: true, data: { match: r.data } } : r);

/**
 * Takes one change from the console's offline queue. A route handler rather than a server action because
 * Next.js sends actions one at a time and they cannot be cancelled: one stuck on bad Wi-Fi would hold up
 * everything behind it. Sending the same item again is harmless.
 */
export async function POST(request: NextRequest) {
  const result = await attempt(async (): Promise<SyncResult> => {
    const user = await requireRole("admin");
    // A page on another site cannot send this type without asking first.
    if (!request.headers.get("content-type")?.startsWith("application/json")) throw new AppError("invalid_input");
    const item = itemInput.parse(await request.json());
    // The functions below check every field again, so an odd payload is refused there.
    const payload = item.payload as never as Record<string, never>;
    const event = { ...payload, id: payload.eventId, matchId: item.matchId, requestId: item.id } as never;
    const change = { ...payload, matchId: item.matchId, requestId: item.id } as never;
    switch (item.kind) {
      case "record_event": return asEvent(await recordEvent(user, event));
      case "edit_event": return asEvent(await editEvent(user, event));
      case "void_event": return asEvent(await voidEvent(user, event));
      case "restore_event": return asEvent(await restoreEvent(user, event));
      case "end_first_half": return asMatch(await endFirstHalf(user, change));
      case "start_second_half": return asMatch(await startSecondHalf(user, change));
      case "end_second_half": return asMatch(await endSecondHalf(user, change));
      case "start_golden": return asMatch(await startGolden(user, change));
      case "end_golden": return asMatch(await endGolden(user, change));
      case "finish_shootout": return asMatch(await finishShootout(user, change));
      case "set_stoppage": return asMatch(await setStoppage(user, change));
    }
  });
  const flat = result.ok ? result.data : result;
  // After the answer, so the console never waits for it.
  if (flat.ok && "match" in flat.data) after(backUpIfDue);
  return Response.json(flat, { status: statusFor(flat), headers: { "Cache-Control": "private, no-store" } });
}
