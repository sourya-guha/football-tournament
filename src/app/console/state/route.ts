import type { NextRequest } from "next/server";
import { getUser } from "@/lib/server/auth";
import { attempt } from "@/lib/server/errors";
import { matchId } from "@/lib/server/inputs";
import { statusFor } from "../guard";
import { loadConsoleState, loadListState } from "../load";

/** Polled by the console: `?match=3` for one match, nothing for the day's list. Organizers only. */
export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("match");
  const result = await attempt(async () => {
    const user = await getUser();
    return id === null ? loadListState(user) : loadConsoleState(user, matchId.parse(Number(id)));
  });
  return Response.json(result, { status: statusFor(result), headers: { "Cache-Control": "private, no-store" } });
}
