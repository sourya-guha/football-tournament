"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Field, Input } from "@/components/ui";
import { browserAuth } from "@/lib/supabase-browser";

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
    <form onSubmit={submit} className="flex max-w-md flex-col gap-4">
      <Field label="New password" hint="At least 8 characters" error={error}>
        {(p) => <Input {...p} name="password" type="password" autoComplete="new-password" minLength={8} required />}
      </Field>
      <Button type="submit" loading={busy}>{busy ? "Saving" : "Save new password"}</Button>
    </form>
  );
}
