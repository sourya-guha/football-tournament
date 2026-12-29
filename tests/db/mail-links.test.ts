import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { listUsers, setRole } from "@/lib/server/admin";
import { db } from "@/lib/server/db";
import { myGamble, saveGamble } from "@/lib/server/gambles";
import { askForLink, emailProved, openLink } from "@/lib/server/mail-links";
import type { AppUser } from "@/lib/server/roles";
import { resetDb, sql } from "../helpers/db";
import { anonClient, createUser, PASSWORD } from "../helpers/factories";
import { CATCHER_ENV, MailCatcher } from "../helpers/mail-catcher";

const post = new MailCatcher();
const NEW = "football-2027";
let admin: AppUser;
let n = 0;
let email: string;
const logIn = (password: string, who = email) => anonClient().auth.signInWithPassword({ email: who, password });
const accounts = () => sql<{ user_id: string; display_name: string; role: string; email_unchecked: boolean }>(
  "select user_id, display_name, role, email_unchecked from public.profiles where email = $1", [email]);
const rows = () => sql<{ email: string | null; token_hash: string | null }>("select email, token_hash from public.mail_links");

/** Asks, waits for the part that comes after the answer, and returns the mail if there is one. */
async function ask(kind: "signup" | "reset", to = email, network: string | null = null) {
  const before = post.mails.length;
  const result = await askForLink({ kind, email: to }, network);
  if (result.ok) await result.data.later();
  return { result, mail: post.mails[before] };
}
async function stranger(password = "strangers-own") {
  const { data, error } = await db().auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  return data.user.id;
}

beforeAll(async () => {
  await resetDb();
  await post.start(3198);
  admin = await createUser("admin");
});
afterAll(() => post.stop());
beforeEach(async () => {
  for (const [name, value] of Object.entries({ ...CATCHER_ENV, MAIL_PORT: "3198", SITE_URL: "https://cup.example" })) vi.stubEnv(name, value);
  email = `mail-${Date.now()}-${n++}@test.local`;
  post.mails.length = 0;
  post.broken = false;
  await sql("truncate public.mail_links");
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await sql("delete from auth.users where email like 'mail-%@test.local'");
});

describe("a new account", () => {
  it("is made only once the mailed link is used, with the name and password chosen there", async () => {
    const { result, mail } = await ask("signup", ` ${email.toUpperCase()} `);
    expect(result.ok).toBe(true);
    expect(mail).toMatchObject({ to: email, subject: "Finish your Boots & Brotherhood Cup account" });
    expect(mail!.link).toBe(`https://cup.example/finish-sign-up#${mail!.token}`);
    expect(await accounts()).toEqual([]);

    // The link itself is nowhere in the database.
    expect(JSON.stringify(await sql("select * from public.mail_links"))).not.toContain(mail!.token);

    expect(await openLink({ token: mail!.token, password: "short", name: "Mehraj" })).toMatchObject({ code: "invalid_input" });
    expect(await openLink({ token: mail!.token, password: NEW })).toMatchObject({ code: "invalid_input" }); // no name
    expect(await openLink({ token: mail!.token, password: NEW, name: " Mehraj ", role: "admin" })).toEqual({ ok: true, data: { email } });
    expect(await accounts()).toMatchObject([{ display_name: "Mehraj", role: "viewer", email_unchecked: false }]);
    expect((await logIn(NEW)).error).toBeNull();
    expect(await rows()).toEqual([{ email: null, token_hash: null }]); // nothing is kept but the count

    expect(await openLink({ token: mail!.token, password: "another-one", name: "X" })).toMatchObject({ code: "link_expired" });
    expect((await logIn("another-one")).error).not.toBeNull();
  });

  it("a link opened twice at once works once", async () => {
    const { mail } = await ask("signup");
    const both = await Promise.all(["Aa", "Bb"].map((name) => openLink({ token: mail!.token, password: NEW, name })));
    expect(both.filter((r) => r.ok)).toHaveLength(1);
    expect(await accounts()).toHaveLength(1);
  });

  it("an address that has an account gets another mail, and the same answer", async () => {
    const id = await stranger();
    const { result, mail } = await ask("signup");
    expect(JSON.stringify(result)).toBe(JSON.stringify((await ask("signup", "mail-nobody@test.local")).result));
    expect(mail!.subject).toBe("You already have a Boots & Brotherhood Cup account");
    expect(mail!.link).toContain("/reset-password#");
    expect((await logIn("strangers-own")).error).toBeNull(); // asking changes nothing

    expect(await openLink({ token: mail!.token, password: NEW })).toMatchObject({ ok: true });
    expect(await accounts()).toMatchObject([{ user_id: id, email_unchecked: false }]);
    expect((await logIn("strangers-own")).error).not.toBeNull();
  });

  it("someone who registered the address directly with the login service gains nothing", async () => {
    await anonClient().auth.signUp({ email, password: "strangers-own" });
    expect(await accounts()).toMatchObject([{ email_unchecked: true }]);
    const { mail } = await ask("signup");
    await openLink({ token: mail!.token, password: NEW });
    expect((await logIn("strangers-own")).error).not.toBeNull();
    expect((await logIn(NEW)).error).toBeNull();
  });
});

describe("a forgotten password", () => {
  it("answers the same for an address without an account, and mails nothing there", async () => {
    await stranger();
    const known = await askForLink({ kind: "reset", email }, null);
    expect(post.mails).toEqual([]); // whatever differs happens after the answer
    const unknown = await ask("reset", "mail-nobody@test.local");
    expect(JSON.stringify(known)).toBe(JSON.stringify(unknown.result));
    expect(unknown.mail).toBeUndefined();
    if (known.ok) await known.data.later();
    expect(post.mails.map((m) => m.to)).toEqual([email]);
    expect((await rows()).filter((r) => r.email)).toEqual([{ email, token_hash: expect.any(String) }]);
  });

  it("changes the password, logs out every device and is written in the log", async () => {
    const id = await stranger("the-old-one");
    const old = anonClient();
    await old.auth.signInWithPassword({ email, password: "the-old-one" });
    const [first, second] = [await ask("reset"), await ask("reset")];
    expect(await openLink({ token: first.mail!.token, password: NEW })).toEqual({ ok: true, data: { email } });
    expect((await logIn("the-old-one")).error).not.toBeNull();
    expect((await old.auth.refreshSession()).error).not.toBeNull();
    expect(await openLink({ token: second.mail!.token, password: "another-one" })).toMatchObject({ code: "link_expired" });
    expect((await logIn(NEW)).error).toBeNull();
    expect(await sql("select actor, action from public.audit_log where target = $1", [`profile:${id}`])).toEqual([{ actor: id, action: "reset_password" }]);
  });

  it("a link stops working after an hour", async () => {
    await stranger();
    const { mail } = await ask("reset");
    await sql("update public.mail_links set asked_at = now() - interval '61 minutes'");
    expect(await openLink({ token: mail!.token, password: NEW })).toMatchObject({ code: "link_expired" });
    for (const token of [undefined, "", "x".repeat(43), "x".repeat(42)]) expect((await openLink({ token, password: NEW })).ok).toBe(false);
  });
});

describe("gamble secrecy", () => {
  it("only a mailed reset clears an admin's password mark, and a pick saved before it stays hidden", async () => {
    const id = await stranger(PASSWORD);
    await sql("update public.profiles set role = 'viewer', team_id = null where team_id = 4");
    await setRole(admin, { userId: id, role: "captain", teamId: 4 });
    const captain: AppUser = { id, email, displayName: "", role: "captain", teamId: 4 };
    const marked = async () => (await sql<{ m: boolean }>("select password_by_admin_at is not null as m from public.profiles where user_id = $1", [id]))[0]!.m;

    await sql("update public.profiles set password_by_admin_at = now() where user_id = $1", [id]);
    await saveGamble(captain, { matchId: 1, pick: "win" });
    const { mail } = await ask("reset");
    expect(await marked()).toBe(true); // asking is not enough
    await anonClient().auth.signInWithPassword({ email, password: PASSWORD }).then(({ data }) => expect(data.user).not.toBeNull());
    expect(await marked()).toBe(true);

    await openLink({ token: mail!.token, password: NEW });
    expect(await marked()).toBe(false);
    expect(await myGamble(captain)).toMatchObject({ data: { matchId: 1, pick: null, canChange: true } });
    // Saved again by whoever has the new password: from then on it shows.
    await saveGamble(captain, { matchId: 1, pick: "loss" });
    expect(await myGamble(captain)).toMatchObject({ data: { pick: "loss" } });
  });
});

describe("when mails can't be sent", () => {
  it("says so, makes nothing and counts nothing", async () => {
    const id = await stranger();
    for (const kind of ["signup", "reset"] as const) {
      vi.stubEnv("MAIL_APP_PASSWORD", "");
      expect((await ask(kind)).result).toMatchObject({ code: "mail_off" });
      vi.stubEnv("MAIL_APP_PASSWORD", "wrong");
      expect((await ask(kind)).result).toMatchObject({ code: "mail_failed" });
      vi.stubEnv("MAIL_APP_PASSWORD", CATCHER_ENV.MAIL_APP_PASSWORD);
    }
    post.broken = true;
    const { result } = await ask("signup", "mail-new@test.local");
    expect(result).toMatchObject({ code: "mail_failed" });
    expect(await rows()).toEqual([]);
    expect(await sql("select 1 from public.profiles where email = 'mail-new@test.local'")).toEqual([]);
    expect((await accounts()).map((a) => a.user_id)).toEqual([id]);
  });

  it("writes no address or link in the server's log", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    post.broken = true;
    await ask("signup");
    expect(log).toHaveBeenCalled();
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/@|#/);
    log.mockRestore();
  });
});

describe("limits", () => {
  it("one inbox gets at most 4 mails an hour, however the address is written", async () => {
    for (let i = 0; i < 4; i++) expect((await ask("signup", `mail-x+${i}@test.local`)).result.ok).toBe(true);
    expect((await ask("reset", "mail-x@test.local")).result).toMatchObject({ code: "mail_too_often" });
    expect((await ask("signup")).result.ok).toBe(true);
    await sql("update public.mail_links set asked_at = now() - interval '2 hours'");
    expect((await ask("signup", "mail-x@test.local")).result.ok).toBe(true);
  });

  it("one network asks for at most 40 an hour, and sign-ups can't use up the resets", async () => {
    const fill = (kind: string, count: number, network: string | null) =>
      sql("insert into public.mail_links (kind, address_key, network_key) select $1, gen_random_uuid()::text, $3 from generate_series(1, $2)", [kind, count, network]);
    await ask("signup", email, "203.0.113.7");
    const [{ network_key } = { network_key: "" }] = await sql<{ network_key: string }>("select network_key from public.mail_links");
    expect(network_key).not.toContain("203.0.113.7");
    await fill("signup", 39, network_key);
    expect((await ask("signup", "mail-y@test.local", "203.0.113.7")).result).toMatchObject({ code: "mail_busy" });
    expect((await ask("signup", "mail-y@test.local", "203.0.113.8")).result.ok).toBe(true);
    await fill("signup", 209, null);
    expect((await ask("signup", "mail-z@test.local")).result).toMatchObject({ code: "mail_busy" });
    expect((await ask("reset", "mail-z@test.local")).result.ok).toBe(true);
    await fill("reset", 149, null);
    expect((await ask("reset", "mail-w@test.local")).result).toMatchObject({ code: "mail_busy" });
  });

  it("rows go after a day", async () => {
    await ask("signup");
    await sql("update public.mail_links set asked_at = now() - interval '25 hours'");
    await ask("signup", "mail-later@test.local");
    expect((await rows()).map((r) => r.email)).toEqual(["mail-later@test.local"]);
  });
});

it("when Google proves who owns the email, a password someone typed before stops working", async () => {
  const id = await stranger();
  const unseen = await emailProved(id);
  expect((await logIn("strangers-own")).error).not.toBeNull();
  expect((await logIn(unseen!)).error).toBeNull(); // how the callback logs the person in again
  expect(await accounts()).toMatchObject([{ email_unchecked: false }]);
  expect(await emailProved(id)).toBeNull();
});

it("an account from Google starts checked, any other doesn't, and admins see which", async () => {
  for (const provider of ["google", "email"]) {
    await sql("insert into auth.users (id, email, raw_app_meta_data) values (gen_random_uuid(), $1, $2)", [`mail-${provider}@test.local`, { provider }]);
  }
  const people = await listUsers(admin);
  const unchecked = (who: string) => people.ok && people.data.find((p) => p.email === who)?.emailUnchecked;
  expect([unchecked("mail-google@test.local"), unchecked("mail-email@test.local")]).toEqual([false, true]);
});
