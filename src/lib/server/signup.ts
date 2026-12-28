import "server-only";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { password } from "./admin";
import { db } from "./db";
import { AppError, attempt, type ServerResult } from "./errors";

/** Far more than the 120 people expected, and few enough that nobody can fill the database. */
const MOST_PER_HOUR = 200;

const input = z.object({
  name: z.string().trim().min(1).max(60),
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  password,
});

/**
 * An account with an email and a password, and no email sent. It can only ever be a viewer until an admin says otherwise,
 * and it is marked, because nobody has checked that the email belongs to whoever typed it.
 */
export const signUp = (given: unknown): Promise<ServerResult> =>
  attempt(async () => {
    const i = input.parse(given);
    const recent = await db().from("profiles").select("user_id", { count: "exact", head: true })
      .eq("email_unchecked", true).gte("created_at", new Date(Date.now() - 3_600_000).toISOString());
    if (recent.error) throw new Error(`Could not count new accounts: ${recent.error.message}`);
    if ((recent.count ?? 0) >= MOST_PER_HOUR) throw new AppError("too_many_accounts");
    const { data, error } = await db().auth.admin.createUser({
      email: i.email, password: i.password, email_confirm: true, user_metadata: { full_name: i.name },
    });
    if (error?.code === "email_exists") throw new AppError("account_exists");
    if (error?.code === "weak_password") throw new AppError("weak_password");
    if (error) throw new Error(`Could not make the account: ${error.message}`);
    const mark = await db().from("profiles").update({ email_unchecked: true }).eq("user_id", data.user.id);
    if (mark.error) {
      await db().auth.admin.deleteUser(data.user.id); // never one that looks checked
      throw new Error(`Could not mark the account: ${mark.error.message}`);
    }
    return undefined;
  });

/**
 * Google has just proved that this person owns the email. If somebody had made an account with it before, that
 * password stops working, so whoever typed it can't get in as them.
 */
export async function emailProved(userId: string): Promise<void> {
  const { data, error } = await db().from("profiles").select("email_unchecked").eq("user_id", userId).maybeSingle();
  if (error) throw new Error(`Could not load the account: ${error.message}`);
  if (!data?.email_unchecked) return;
  const changed = await db().auth.admin.updateUserById(userId, { password: randomBytes(32).toString("base64url") });
  if (changed.error) throw new Error(`Could not retire the password: ${changed.error.message}`);
  const mark = await db().from("profiles").update({ email_unchecked: false }).eq("user_id", userId);
  if (mark.error) throw new Error(`Could not mark the account: ${mark.error.message}`);
}
