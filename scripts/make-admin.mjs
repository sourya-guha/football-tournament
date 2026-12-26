// Makes an existing account the first admin. The person must have logged in once.
// Usage: node --env-file=.env.local scripts/make-admin.mjs person@example.com
import { createClient } from "@supabase/supabase-js";

const email = process.argv[2]?.trim().toLowerCase();
const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SECRET_KEY: key } = process.env;
if (!email || !url || !key) {
  console.error("Usage: node --env-file=.env.local scripts/make-admin.mjs person@example.com");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false } });
const { data, error } = await db.from("profiles").update({ role: "admin", team_id: null }).eq("email", email).select("email");
if (error || data.length !== 1) {
  console.error(error?.message ?? `No account uses ${email}. Ask them to log in once first.`);
  process.exit(1);
}
console.log(`${email} is now an admin on ${new URL(url).host}.`);
