import { createBrowserClient } from "@supabase/ssr";

/**
 * Login only: it cannot read any table. Signing in from the browser keeps Supabase's rate limits
 * per visitor; from the server, everyone would share one address.
 */
export const browserAuth = () =>
  createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!).auth;
