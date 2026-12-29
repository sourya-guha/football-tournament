import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { safePath } from "@/lib/safe-path";
import { authClient } from "@/lib/server/auth";
import { emailProved } from "@/lib/server/mail-links";

/** Google login comes back here. The site's own mails lead to their own pages. */
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const next = safePath(request.nextUrl.searchParams.get("next"), "/login");
  if (code) {
    const auth = (await authClient()).auth;
    const { data, error } = await auth.exchangeCodeForSession(code);
    if (!error) {
      try {
        const unseen = await emailProved(data.user.id);
        if (unseen) {
          const again = await auth.signInWithPassword({ email: data.user.email!, password: unseen });
          if (again.error) throw new Error(`Could not log in again: ${again.error.code ?? "no answer"}`);
        }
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
