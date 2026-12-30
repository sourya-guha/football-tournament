"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Field, Input, StatusMessage, cx } from "@/components/ui";
import type { ServerResult } from "@/lib/server/errors";
import { browserAuth } from "@/lib/supabase-browser";
import { DOOR_BUTTON, DOOR_INPUT } from "./door-styles";
import { LoginDoor } from "./login-door";

type Mode = "login" | "create" | "forgot";
const COPY: Record<Mode, { title: string; button: string; busy: string }> = {
  login: { title: "Log in", button: "Log in", busy: "Logging in" },
  create: { title: "Create an account", button: "Mail me a link", busy: "Sending" },
  forgot: { title: "Forgot your password?", button: "Mail me a link", busy: "Sending" },
};

function explain(code: string | undefined): string {
  switch (code) {
    case "invalid_credentials": return "That email and password don't match an account.";
    case "email_not_confirmed": return "This email isn't confirmed yet. Choose Forgot your password? to get a link by mail.";
    case "over_request_rate_limit": return "Too many tries. Wait a few minutes and try again.";
    default: return "That didn't work. Check your connection and try again.";
  }
}

/** Returns what went wrong, or null. */
async function logIn(email: string, password: string): Promise<string | null> {
  const { error } = await browserAuth().signInWithPassword({ email, password });
  if (!error) return null;
  if (error.code) return error.code;
  // No answer at all: this network may be blocking the login service, so our own server asks for us.
  const response = await fetch("/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
  return ((await response.json()) as { code: string | null }).code;
}

/** Asks for a link by mail. Returns what went wrong, or null. */
async function askForLink(kind: "signup" | "reset", email: string): Promise<string | null> {
  const response = await fetch("/api/mail-link", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, email }) });
  const result = (await response.json()) as ServerResult;
  if (result.ok) return null;
  return result.code === "invalid_input" ? "Check the email address." : result.error;
}

export function LoginForm({ next, google, linkProblem, start = "login" }: { next: string; google: boolean; linkProblem: boolean; start?: Mode }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(start);
  const [busy, setBusy] = useState<"form" | "google" | null>(null);
  const [error, setError] = useState<string | null>(linkProblem ? "That link has expired or was already used. Try again." : null);
  /** Where the last link went, and how often one was sent there. */
  const [sent, setSent] = useState<{ email: string; times: number } | null>(null);
  const copy = COPY[mode];
  const callback = (path: string) => `${location.origin}/auth/callback?next=${encodeURIComponent(path)}`;

  function change(to: Mode) {
    setMode(to);
    setError(null);
    setSent(null);
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = new FormData(e.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "");
    const email = text("email").trim();
    setBusy("form");
    setError(null);
    let entered = false;
    try {
      if (mode !== "login") {
        const to = sent?.email ?? email;
        const refused = await askForLink(mode === "create" ? "signup" : "reset", to);
        if (refused) return setError(refused);
        return setSent({ email: to, times: (sent?.times ?? 0) + 1 });
      }
      const problem = await logIn(email, text("password"));
      if (problem) return setError(explain(problem));
      entered = true;
      router.replace(next);
      router.refresh();
    } catch {
      setError(explain(undefined));
    } finally {
      // Once in, the button stays busy until the next page takes over. Looking ready again would read as a failure.
      if (!entered) setBusy(null);
    }
  }

  async function withGoogle() {
    setBusy("google");
    setError(null);
    const { error } = await browserAuth().signInWithOAuth({ provider: "google", options: { redirectTo: callback(next) } });
    if (error) {
      setError(explain(error.code));
      setBusy(null);
    }
  }

  return (
    <LoginDoor title={copy.title}>
      {error && <StatusMessage tone="error" className="mb-4">{error}</StatusMessage>}
      {sent ? (
        <form onSubmit={submit} className="flex flex-col gap-4">
          <StatusMessage tone="success">
            {sent.times > 1 && "Sent again. "}
            {mode === "create"
              ? <>We sent a link to <strong className="break-all">{sent.email}</strong>. Open it to choose your name and password.</>
              : <>If <strong className="break-all">{sent.email}</strong> has an account, a link is on its way. Open it to choose a new password.</>}
          </StatusMessage>
          <p><strong>Check your spam folder too.</strong> The mail often lands there. The link works for 1 hour.</p>
          <Button type="submit" variant="quiet" className={DOOR_BUTTON} loading={busy === "form"}>{busy === "form" ? copy.busy : "Send it again"}</Button>
        </form>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4">
          {mode !== "login" && (
            <p>
              {mode === "create" ? "We mail you a link. Open it to choose your name and password." : "We mail you a link for choosing a new one."}
              {" "}<strong>If you don&apos;t see it, check your spam folder.</strong>
            </p>
          )}
          <Field label="Email">{(p) => <Input {...p} className={DOOR_INPUT} name="email" type="email" autoComplete="email" required />}</Field>
          {mode === "login" && (
            <Field label="Password">
              {(p) => <Input {...p} className={DOOR_INPUT} name="password" type="password" autoComplete="current-password" maxLength={72} required />}
            </Field>
          )}
          <Button type="submit" className={DOOR_BUTTON} loading={busy === "form"}>{busy === "form" ? copy.busy : copy.button}</Button>
        </form>
      )}
      {google && (
        <Button variant="quiet" className={cx(DOOR_BUTTON, "mt-3 border-white! bg-white! text-navy! hover:bg-pale!")} loading={busy === "google"} onClick={withGoogle}>
          {busy !== "google" && <GoogleLogo />}
          Continue with Google
        </Button>
      )}
      <div className="mt-2 flex flex-wrap justify-between gap-x-5">
        {(["login", "create", "forgot"] as const).filter((m) => m !== mode).map((m) => (
          <button key={m} type="button" onClick={() => change(m)} className="min-h-tap font-bold text-accent underline underline-offset-4 hover:text-ink">
            {m === "login" ? "Log in" : m === "create" ? "Create an account" : "Forgot your password?"}
          </button>
        ))}
      </div>
    </LoginDoor>
  );
}

function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}
