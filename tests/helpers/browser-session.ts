import type { BrowserContext } from "@playwright/test";
import { createServerClient } from "@supabase/ssr";
import type { AppUser } from "@/lib/server/roles";
import { signIn } from "./factories";

/** Logs a browser in without the login page: real tokens, stored in the same cookies the app sets. */
export async function addSession(context: BrowserContext, user: AppUser, baseURL: string) {
  const { data } = await (await signIn(user.email)).auth.getSession();
  if (!data.session) throw new Error(`No session for ${user.email}`);
  const cookies = new Map<string, string>();
  const client = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => [...cookies].map(([name, value]) => ({ name, value })),
      setAll: (list) => list.forEach(({ name, value }) => cookies.set(name, value)),
    },
  });
  const { error } = await client.auth.setSession(data.session);
  if (error) throw error;
  await context.addCookies([...cookies].map(([name, value]) => ({ name, value, url: baseURL, sameSite: "Lax" as const })));
}
