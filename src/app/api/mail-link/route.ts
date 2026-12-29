import { after } from "next/server";
import { NO_CACHE } from "@/lib/server/cache-headers";
import { askForLink } from "@/lib/server/mail-links";

/** Mails a link for making an account or choosing a new password. */
export async function POST(request: Request) {
  const from = request.headers.get("sec-fetch-site");
  if (from !== null && from !== "same-origin") return new Response(null, { status: 403, headers: NO_CACHE });
  // Vercel writes this header itself, so visitors can't pretend to be on another network.
  const result = await askForLink(await request.json().catch(() => null), request.headers.get("x-forwarded-for"));
  if (!result.ok) return Response.json(result, { status: 400, headers: NO_CACHE });
  after(result.data.later);
  return Response.json({ ok: true }, { headers: NO_CACHE });
}
