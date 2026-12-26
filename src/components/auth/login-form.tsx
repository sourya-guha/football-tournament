"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Field, Input, StatusMessage } from "@/components/ui";
import { browserAuth } from "@/lib/supabase-browser";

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
    <div className="max-w-md">
      <h1 className="mb-2 font-display text-2xl font-bold md:text-3xl">{copy.title}</h1>
      <p className="mb-6 text-dust">You only need an account if you&apos;re a captain or an organizer. Scores are open to everyone.</p>
      {error && <StatusMessage tone="error" className="mb-4">{error}</StatusMessage>}
      {notice && <StatusMessage tone="success" className="mb-4">{notice}</StatusMessage>}
      {google && mode !== "forgot" && (
        <Button variant="quiet" className="mb-6 w-full" loading={busy === "google"} onClick={withGoogle}>
          Continue with Google
        </Button>
      )}
      <form onSubmit={submit} className="flex flex-col gap-4">
        {mode === "create" && (
          <Field label="Your name">{(p) => <Input {...p} name="name" autoComplete="name" required maxLength={60} />}</Field>
        )}
        <Field label="Email">{(p) => <Input {...p} name="email" type="email" autoComplete="email" required />}</Field>
        {mode !== "forgot" && (
          <Field label="Password" hint={mode === "create" ? "At least 8 characters" : undefined}>
            {(p) => (
              <Input
                {...p}
                name="password"
                type="password"
                autoComplete={mode === "create" ? "new-password" : "current-password"}
                minLength={mode === "create" ? 8 : undefined}
                required
              />
            )}
          </Field>
        )}
        <Button type="submit" loading={busy === "form"}>{busy === "form" ? copy.busy : copy.button}</Button>
      </form>
      <div className="mt-6 flex flex-wrap gap-x-6">
        {(["login", "create", "forgot"] as const).filter((m) => m !== mode).map((m) => (
          <button key={m} type="button" onClick={() => change(m)} className="min-h-tap text-dust underline underline-offset-4 hover:text-ivory">
            {m === "login" ? "Log in" : m === "create" ? "Create an account" : "Forgot your password?"}
          </button>
        ))}
      </div>
    </div>
  );
}
