"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Field, Input, StatusMessage, cx } from "@/components/ui";
import { browserAuth } from "@/lib/supabase-browser";
import { DOOR_BUTTON, DOOR_INPUT } from "./door-styles";
import { LoginDoor } from "./login-door";

type Mode = "login" | "create" | "forgot";
const COPY: Record<Mode, { title: string; button: string; busy: string }> = {
  login: { title: "Log in", button: "Log in", busy: "Logging in" },
  create: { title: "Create an account", button: "Create account", busy: "Creating account" },
  forgot: { title: "Reset your password", button: "Email me a link", busy: "Sending" },
};

function explain(code: string | undefined): string {
  switch (code) {
    case "invalid_credentials": return "That email and password don't match an account.";
    case "email_not_confirmed": return "Open the link we emailed you first, then log in.";
    case "user_already_exists": case "email_exists": return "That email already has an account. Log in instead.";
    case "weak_password": return "Use at least 8 characters.";
    case "over_request_rate_limit": case "over_email_send_rate_limit": return "Too many tries. Wait a few minutes and try again.";
    default: return "That didn't work. Check your connection and try again.";
  }
}

export function LoginForm({ next, google, linkProblem }: { next: string; google: boolean; linkProblem: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [busy, setBusy] = useState<"form" | "google" | null>(null);
  const [error, setError] = useState<string | null>(linkProblem ? "That link has expired or was already used. Try again." : null);
  const [notice, setNotice] = useState<string | null>(null);
  const copy = COPY[mode];
  const callback = (path: string) => `${location.origin}/auth/callback?next=${encodeURIComponent(path)}`;

  function change(to: Mode) {
    setMode(to);
    setError(null);
    setNotice(null);
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = new FormData(e.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "");
    const email = text("email").trim();
    setBusy("form");
    setError(null);
    setNotice(null);
    try {
      const auth = browserAuth();
      if (mode === "forgot") {
        const { error } = await auth.resetPasswordForEmail(email, { redirectTo: callback("/reset-password") });
        if (error) return setError(explain(error.code));
        return setNotice("If that email has an account, a link is on its way.");
      }
      if (mode === "create") {
        const { data, error } = await auth.signUp({
          email,
          password: text("password"),
          options: { data: { full_name: text("name").trim() }, emailRedirectTo: callback(next) },
        });
        if (error) return setError(explain(error.code));
        if (!data.session) return setNotice("Check your email and open the link to finish.");
      } else {
        const { error } = await auth.signInWithPassword({ email, password: text("password") });
        if (error) return setError(explain(error.code));
      }
      router.replace(next);
      router.refresh();
    } catch {
      setError(explain(undefined));
    } finally {
      setBusy(null);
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
      {notice && <StatusMessage tone="success" className="mb-4">{notice}</StatusMessage>}
      <form onSubmit={submit} className="flex flex-col gap-4">
        {mode === "create" && (
          <Field label="Your name">{(p) => <Input {...p} className={DOOR_INPUT} name="name" autoComplete="name" required maxLength={60} />}</Field>
        )}
        <Field label="Email">{(p) => <Input {...p} className={DOOR_INPUT} name="email" type="email" autoComplete="email" required />}</Field>
        {mode !== "forgot" && (
          <Field label="Password" hint={mode === "create" ? "At least 8 characters" : undefined}>
            {(p) => (
              <Input
                {...p}
                className={DOOR_INPUT}
                name="password"
                type="password"
                autoComplete={mode === "create" ? "new-password" : "current-password"}
                minLength={mode === "create" ? 8 : undefined}
                required
              />
            )}
          </Field>
        )}
        <Button type="submit" className={DOOR_BUTTON} loading={busy === "form"}>{busy === "form" ? copy.busy : copy.button}</Button>
      </form>
      {google && mode !== "forgot" && (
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
