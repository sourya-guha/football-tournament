import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import ejs from "ejs";
import nodemailer from "nodemailer";
import { AppError } from "./errors";

/** The words of each mail. The look is in src/mail, which next.config.ts adds to the build. */
const MAILS = {
  signup: {
    subject: "Finish your Boots & Brotherhood Cup account",
    heading: "One step left",
    message: "Open the link to choose your name and password. Your account is made after that.",
    button: "Finish my account",
    ignore: "If you didn't ask for an account, ignore this mail: none is made.",
    page: "/finish-sign-up",
  },
  /** Sent instead of `signup` to someone who has an account, so the page never tells a stranger who has one. */
  existing: {
    subject: "You already have a Boots & Brotherhood Cup account",
    heading: "You already have an account",
    message: "Someone asked for a new account with this email. If it was you, log in as usual, or open the link to choose a new password.",
    button: "Choose a new password",
    ignore: "If it wasn't you, ignore this mail: nothing changes.",
    page: "/reset-password",
  },
  reset: {
    subject: "Choose a new password for the Boots & Brotherhood Cup",
    heading: "Choose a new password",
    message: "Open the link to choose a new password. Every device that is logged in to your account is then logged out.",
    button: "Choose a new password",
    ignore: "If you didn't ask for this, ignore this mail: your password stays as it is.",
    page: "/reset-password",
  },
} as const;
export type MailKind = keyof typeof MAILS;

const isThisComputer = (host: string) => host === "127.0.0.1" || host === "localhost";

/** Where links lead. Never taken from the request, whose Host header a stranger can choose. Null when it isn't known. */
export function siteAddress(): string | null {
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const given = process.env.SITE_URL || (vercel ? `https://${vercel}` : process.env.NODE_ENV === "production" ? "" : "http://127.0.0.1:3101");
  try {
    const url = new URL(given);
    return url.protocol === "https:" || (url.protocol === "http:" && isThisComputer(url.hostname)) ? url.origin : null;
  } catch {
    return null;
  }
}

/** Throws `mail_off` while the mailbox isn't set up. Read each time, so tests can change the settings. */
function mailbox() {
  const { MAIL_USER: user, MAIL_APP_PASSWORD: password, MAIL_FROM_NAME: name, MAIL_HOST: host = "", MAIL_PORT } = process.env;
  const site = siteAddress();
  if (!user || !password || !site) throw new AppError("mail_off");
  const port = Number(MAIL_PORT || 465);
  const local = isThisComputer(host);
  return {
    site,
    from: { name: name || "Boots & Brotherhood Cup", address: user },
    transport: nodemailer.createTransport({
      host: host || "smtp.gmail.com",
      port,
      // Never in the clear, except to a mail catcher on this computer.
      secure: port === 465,
      requireTLS: !local,
      // Google shows an App Password in four groups, and the spaces are not part of it.
      auth: { user, pass: password.replace(/\s/g, "") },
      connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 12_000,
      disableFileAccess: true, disableUrlAccess: true,
    }),
  };
}

/** The error itself can quote the address, so only its codes are logged. */
function failed(e: unknown): never {
  if (e instanceof AppError) throw e;
  const { code, errno, responseCode } = (e ?? {}) as { code?: string; errno?: number; responseCode?: number };
  console.error(`A mail could not be sent: ${[code ?? "unknown reason", errno, responseCode].filter(Boolean).join(" ")}`);
  throw new AppError("mail_failed");
}

/** Connects and logs in to the mailbox without sending anything. */
export async function checkMailbox(): Promise<void> {
  const { transport } = mailbox();
  try {
    await transport.verify();
  } catch (e) {
    failed(e);
  } finally {
    transport.close();
  }
}

export async function composeMail(kind: MailKind, link: string): Promise<{ subject: string; html: string; text: string }> {
  const fill = async (file: string, options?: ejs.Options) =>
    ejs.render(await readFile(path.join(process.cwd(), "src/mail", file), "utf8"), { ...MAILS[kind], link }, { ...options, async: false });
  // Plain text has no tags to escape, and would show "&#39;" as it is.
  const [html, text] = await Promise.all([fill("link.html.ejs"), fill("link.txt.ejs", { escape: String })]);
  return { subject: MAILS[kind].subject, html, text };
}

/** Throws `mail_off` or `mail_failed`. */
export async function sendLink(kind: MailKind, to: string, token: string): Promise<void> {
  const { transport, from, site } = mailbox();
  try {
    // After the #, a browser never sends it to a server, so the token reaches no access log.
    const mail = await composeMail(kind, `${site}${MAILS[kind].page}#${token}`);
    await transport.sendMail({ ...mail, from, to: { name: "", address: to }, headers: { "Auto-Submitted": "auto-generated" } });
  } catch (e) {
    failed(e);
  } finally {
    transport.close();
  }
}
