"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Field, Input } from "@/components/ui";
import { browserAuth } from "@/lib/supabase-browser";
import { DOOR_BUTTON, DOOR_INPUT } from "./door-styles";
import { LoginDoor } from "./login-door";

export function NewPasswordForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const password = String(new FormData(e.currentTarget).get("password") ?? "");
    const { error } = await browserAuth().updateUser({ password });
    setBusy(false);
    if (error) {
      return setError(error.code === "same_password" ? "That's your current password. Choose a different one." : "That didn't work. Try again.");
    }
    router.replace("/login");
    router.refresh();
  }

  return (
    <LoginDoor title="Choose a new password">
      <form onSubmit={submit} className="flex flex-col gap-4 pb-3">
        <Field label="New password" hint="At least 8 characters" error={error}>
          {(p) => <Input {...p} className={DOOR_INPUT} name="password" type="password" autoComplete="new-password" minLength={8} required />}
        </Field>
        <Button type="submit" className={DOOR_BUTTON} loading={busy}>{busy ? "Saving" : "Save new password"}</Button>
      </form>
    </LoginDoor>
  );
}
