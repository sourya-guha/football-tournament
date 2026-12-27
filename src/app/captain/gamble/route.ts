import type { NextRequest } from "next/server";
import { statusFor } from "@/app/console/guard";
import { getUser } from "@/lib/server/auth";
import { AppError, attempt } from "@/lib/server/errors";
import { saveGamble } from "@/lib/server/gambles";

/** Not a server action, because `next dev` prints every action's arguments in the terminal, and a pick must never be logged. */
export async function POST(request: NextRequest) {
  const parsed = await attempt(async () => {
    if (!request.headers.get("content-type")?.startsWith("application/json")) throw new AppError("invalid_input");
    const user = await getUser();
    // Broken JSON would otherwise be logged with a piece of the text in it.
    const body = await request.json().catch(() => { throw new AppError("invalid_input"); });
    return { user, body };
  });
  const result = parsed.ok ? await saveGamble(parsed.data.user, parsed.data.body) : parsed;
  return Response.json(result, { status: statusFor(result), headers: { "Cache-Control": "private, no-store" } });
}
