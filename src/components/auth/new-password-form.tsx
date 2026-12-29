"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button, Field, Input, StatusMessage } from "@/components/ui";
import type { ServerResult } from "@/lib/server/errors";
import { DOOR_BUTTON, DOOR_INPUT } from "./door-styles";
import { LoginDoor } from "./login-door";

/** Where a mailed link leads. The link is used up by the button, not by opening the page: mail scanners open links too. */
export function NewPasswordForm({ newAccount = false }: { newAccount?: boolean }) {
  const router = useRouter();
  const token = useRef("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expired, setExpired] = useState(false);

  // The token comes after the #, and leaves the address bar at once so that it isn't kept in the history.
  useEffect(() => {
    const take = () => {
      if (!location.hash) return;
      token.current = location.hash.slice(1);
      history.replaceState(null, "", location.pathname);
      setExpired(false);
      setError(null);
    };
    take();
    addEventListener("hashchange", take); // another link opened in the same tab
    return () => removeEventListener("hashchange", take);
  }, []);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    if (!token.current) return setError("Open the link in the mail again, then fill this in.");
    const form = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    let done = false;
    try {
      const response = await fetch("/api/new-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: token.current, password: String(form.get("password") ?? ""), ...(newAccount && { name: String(form.get("name") ?? "") }) }),
      });
      const result = (await response.json()) as ServerResult;
      if (!result.ok) {
        setExpired(result.code === "link_expired");
        return setError(result.code === "invalid_input" ? `${newAccount ? "Fill in your name, and use" : "Use"} 8 to 72 characters for the password.` : result.error);
      }
      done = true;
      router.replace("/login");
      router.refresh();
    } catch {
      setError("That didn't work. Check your connection and try again.");
    } finally {
      if (!done) setBusy(false);
    }
  }

  return (
    <LoginDoor title={newAccount ? "Finish your account" : "Choose a new password"}>
      {error && <StatusMessage tone="error" className="mb-4">{error}</StatusMessage>}
      {expired ? (
        <p className="pb-3">
          <Link href={`/login?ask=${newAccount ? "create" : "forgot"}`} className="inline-flex min-h-tap items-center font-bold text-accent underline underline-offset-4 hover:text-ink">Ask for a new link</Link>
        </p>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4 pb-3">
          {newAccount && (
            <Field label="Your name">{(p) => <Input {...p} className={DOOR_INPUT} name="name" autoComplete="name" required maxLength={60} />}</Field>
          )}
          <Field label={newAccount ? "Password" : "New password"} hint="At least 8 characters">
            {(p) => <Input {...p} className={DOOR_INPUT} name="password" type="password" autoComplete="new-password" minLength={8} maxLength={72} required />}
          </Field>
          <Button type="submit" className={DOOR_BUTTON} loading={busy}>{busy ? "Saving" : newAccount ? "Create account" : "Save new password"}</Button>
          {!newAccount && <p className="text-center text-sm text-muted">Every other device is then logged out.</p>}
        </form>
      )}
    </LoginDoor>
  );
}
