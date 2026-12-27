import type { NextRequest } from "next/server";
import { getUser } from "@/lib/server/auth";
import { AppError, attempt } from "@/lib/server/errors";
import { openWithCode } from "@/lib/server/gambles";
import { statusFor } from "../guard";

/**
 * Opens a gamble with the captain's code. Not a server action, because `next dev` prints every action's
 * arguments in the terminal, and a code must never be logged. It travels in the body, never in the URL.
 */
export async function POST(request: NextRequest) {
  const parsed = await attempt(async () => {
    if (!request.headers.get("content-type")?.startsWith("application/json")) throw new AppError("invalid_input");
    const user = await getUser();
    // Broken JSON would otherwise be logged with a piece of the text in it.
    const body = await request.json().catch(() => { throw new AppError("invalid_input"); });
    return { user, body };
  });
  const result = parsed.ok ? await openWithCode(parsed.data.user, parsed.data.body) : parsed;
  return Response.json(result, { status: statusFor(result), headers: { "Cache-Control": "private, no-store" } });
}
