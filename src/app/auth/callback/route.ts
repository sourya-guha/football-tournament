import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { safePath } from "@/lib/safe-path";
import { authClient } from "@/lib/server/auth";
import { emailProved } from "@/lib/server/signup";

/** Google login, email confirmation and password reset links all come back here. */
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const next = safePath(request.nextUrl.searchParams.get("next"), "/login");
  if (code) {
    const auth = (await authClient()).auth;
    const { data, error } = await auth.exchangeCodeForSession(code);
    if (!error) {
      try {
        await emailProved(data.user.id);
      } catch (e) {
        console.error(e instanceof Error ? e.message : "Could not check the account");
        await auth.signOut();
        redirect("/login?problem=link");
      }
      redirect(next);
    }
  }
  redirect("/login?problem=link");
}
