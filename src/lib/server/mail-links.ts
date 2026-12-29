import "server-only";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { isIPv6 } from "node:net";
import { z } from "zod";
import { db, env, rpc } from "./db";
import { AppError, attempt, type ServerResult } from "./errors";
import { password } from "./inputs";
import { checkMailbox, sendLink, type MailKind } from "./mail";

const LINK_WORKS_MS = 3_600_000;

const askInput = z.object({
  kind: z.enum(["signup", "reset"]),
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
});

const hash = (token: string) => createHash("sha256").update(token).digest("hex");
/** For counting only. Without the server's key nobody can tell which address or network it was. */
const scramble = (text: string) => createHmac("sha256", env("SUPABASE_SECRET_KEY")).update(`mail-limit:${text}`).digest("base64url");

/** Different spellings that reach the same inbox, so they share one limit. */
export function inboxOf(email: string): string {
  const [name = "", domain = ""] = email.split("@");
  const plain = name.replace(/\+.*$/, "");
  return domain === "gmail.com" || domain === "googlemail.com" ? `${plain.replaceAll(".", "")}@gmail.com` : `${plain}@${domain}`;
}

/** One home or phone has a whole block of IPv6 addresses, named by the first four groups. */
export function networkOf(address: string | null): string | null {
  const ip = address?.split(",")[0]?.trim();
  if (!ip) return null;
  if (!isIPv6(ip) || ip.startsWith("::ffff:")) return ip;
  const [start = "", end] = ip.split("::");
  const groups = start.split(":").filter(Boolean);
  if (end !== undefined) while (groups.length < 4) groups.push("0");
  return groups.slice(0, 4).join(":");
}

async function findAccount(email: string) {
  const { data, error } = await db().from("profiles").select("user_id, password_by_admin_at").eq("email", email).maybeSingle();
  if (error) throw new Error(`Could not look for the account: ${error.message}`);
  return data as { user_id: string; password_by_admin_at: string | null } | null;
}

async function mailLink(slot: string, kind: MailKind, email: string) {
  const token = randomBytes(32).toString("base64url");
  const { error } = await db().from("mail_links").update({ email, token_hash: hash(token) }).eq("id", slot);
  if (error) throw new Error(`Could not save the link: ${error.message}`);
  await sendLink(kind, email, token);
}

/**
 * Mails a link that proves the address belongs to whoever opens it. No account is made before that.
 *
 * The answer never depends on whether the address has an account. For a reset, whatever does depend on it is in `later`,
 * to be run once the answer has been sent, so that not even the time it takes gives that away.
 */
export const askForLink = (given: unknown, network: string | null): Promise<ServerResult<{ later: () => Promise<void> }>> =>
  attempt(async () => {
    const { kind, email } = askInput.parse(given);
    const from = networkOf(network);
    const slot = await rpc<string>("take_mail_slot", { p_kind: kind, p_address: scramble(inboxOf(email)), p_network: from && scramble(from) });
    try {
      if (kind === "signup") {
        await mailLink(slot, (await findAccount(email)) ? "existing" : "signup", email);
        return { later: async () => {} };
      }
      await checkMailbox();
    } catch (e) {
      // Nothing went out, so it doesn't count and its link never works.
      await db().from("mail_links").delete().eq("id", slot);
      throw e;
    }
    return {
      later: async () => {
        try {
          if (await findAccount(email)) await mailLink(slot, "reset", email);
        } catch (e) {
          // A failed mail has logged its own reason.
          if (!(e instanceof AppError)) console.error(e instanceof Error ? e.message : "Could not send a reset link");
        }
      },
    };
  });

/** Whoever gets in with the new password may not be who saved the gamble, so its pick is not shown again until it is opened. */
async function forgetWhoGambled(userId: string) {
  const { error } = await db().from("gambles").update({ placed_by: null }).eq("placed_by", userId);
  if (error) throw new Error(`Could not hide the gamble: ${error.message}`);
}

/** Gives an account that exists the new password. The login service then ends every session the account had. */
async function changePassword(account: { user_id: string; password_by_admin_at: string | null }, newPassword: string) {
  const { user_id: id, password_by_admin_at: byAdmin } = account;
  await forgetWhoGambled(id);
  const changed = await db().auth.admin.updateUserById(id, { password: newPassword, email_confirm: true });
  if (changed.error?.code === "weak_password") throw new AppError("weak_password");
  if (changed.error) throw new Error(`Could not change the password: ${changed.error.message}`);
  if (byAdmin) {
    // Only the mark read at the start: an admin who set another password since then knows that one.
    const { error } = await db().from("profiles").update({ password_by_admin_at: null }).eq("user_id", id).eq("password_by_admin_at", byAdmin);
    if (error) throw new Error(`Could not mark the account: ${error.message}`);
  }
  const log = await db().from("audit_log").insert({ actor: id, action: "reset_password", target: `profile:${id}` });
  if (log.error) throw new Error(`Could not write the audit log: ${log.error.message}`);
}

async function makeAccount(email: string, name: string, newPassword: string): Promise<string> {
  const { data, error } = await db().auth.admin.createUser({ email, password: newPassword, email_confirm: true, user_metadata: { full_name: name } });
  if (error?.code === "weak_password") throw new AppError("weak_password");
  if (error) throw new Error(`Could not make the account: ${error.message}`);
  return data.user.id;
}

const openInput = z.object({
  token: z.string().regex(/^[\w-]{43}$/),
  password,
  /** Needed when the link makes a new account. */
  name: z.string().trim().min(1).max(60).optional(),
});

/**
 * Uses up a link: chooses the password of the account with that address, or makes the account. The password is only ever
 * chosen here, by someone who can read the address's mail, so a stranger who typed the address first gains nothing.
 */
export const openLink = (given: unknown): Promise<ServerResult<{ email: string }>> =>
  attempt(async () => {
    const i = openInput.parse(given);
    const token = hash(i.token);
    // Taken in one step, so two tries at once can't both use it.
    const { data: link, error } = await db().from("mail_links").update({ token_hash: null })
      .eq("token_hash", token).gt("asked_at", new Date(Date.now() - LINK_WORKS_MS).toISOString()).select("id, kind, email").maybeSingle();
    if (error) throw new Error(`Could not use the link: ${error.message}`);
    if (!link) throw new AppError("link_expired");
    const email = link.email as string;
    try {
      const account = await findAccount(email);
      if (!account && link.kind === "reset") throw new AppError("link_expired");
      if (!account && !i.name) throw new AppError("invalid_input");
      const id = account?.user_id ?? (await makeAccount(email, i.name!, i.password));
      if (account) await changePassword(account, i.password);
      const mark = await db().from("profiles").update({ email_unchecked: false }).eq("user_id", id);
      if (mark.error) throw new Error(`Could not mark the account: ${mark.error.message}`);
    } catch (e) {
      // The person can correct the form, or try again.
      await db().from("mail_links").update({ token_hash: token }).eq("id", link.id);
      throw e;
    }
    // Any other link to this address stops working too.
    const closed = await db().from("mail_links").update({ token_hash: null, email: null }).eq("email", email);
    if (closed.error) console.error(`Could not close old links: ${closed.error.message}`);
    return { email };
  });

/**
 * Google has just proved that this person owns the email. If somebody had made an account with it before, that password
 * stops working, so whoever typed it can't get in as them. This also ends the new session, so the answer is a password
 * nobody has seen, for logging in again at once. Null when there was nothing to do.
 */
export async function emailProved(userId: string): Promise<string | null> {
  const { data, error } = await db().from("profiles").select("email_unchecked").eq("user_id", userId).maybeSingle();
  if (error) throw new Error(`Could not load the account: ${error.message}`);
  if (!data?.email_unchecked) return null;
  const unseen = randomBytes(32).toString("base64url");
  const changed = await db().auth.admin.updateUserById(userId, { password: unseen });
  if (changed.error) throw new Error(`Could not retire the password: ${changed.error.message}`);
  const mark = await db().from("profiles").update({ email_unchecked: false }).eq("user_id", userId);
  if (mark.error) throw new Error(`Could not mark the account: ${mark.error.message}`);
  return unseen;
}
