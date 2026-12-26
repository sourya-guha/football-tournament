import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { safePath } from "@/lib/safe-path";
import { authClient } from "@/lib/server/auth";

/** Google login, email confirmation and password reset links all come back here. */
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const next = safePath(request.nextUrl.searchParams.get("next"), "/login");
  if (code) {
    const { error } = await (await authClient()).auth.exchangeCodeForSession(code);
    if (!error) redirect(next);
  }
  redirect("/login?problem=link");
}
