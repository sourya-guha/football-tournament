import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Refreshes the login session on every page that reads it, public ones included: a page cannot save a
 * refreshed session itself, and losing one logs the person out. Access checks happen in the pages and actions.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  // Most viewers never log in, so skip the work for them.
  if (!request.cookies.getAll().some((c) => c.name.startsWith("sb-"))) return response;

  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });
  // Nothing may run between creating the client and this call, or people get logged out at random.
  await supabase.auth.getClaims();
  return response;
}

export const config = {
  matcher: [
    "/captain/:path*", "/console/:path*", "/admin/:path*", "/dashboard", "/login", "/reset-password",
    "/", "/table", "/matches/:path*", "/teams/:path*", "/players/:path*", "/leaders", "/awards/:path*", "/gallery", "/organizers",
  ],
};
