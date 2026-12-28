"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { setPosterHiddenAction } from "@/app/(public)/teams/actions";
import { Button, useToast } from "../ui";

/** Admins only; the server checks again. */
export function PosterSwitch({ teamId, teamName, hidden }: { teamId: number; teamName: string; hidden: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [drawing, startDrawing] = useTransition();
  const busy = saving || drawing;

  async function change() {
    if (busy) return;
    setSaving(true);
    try {
      const result = await setPosterHiddenAction({ teamId, hidden: !hidden });
      if (!result.ok) return toast(result.error, "error");
      toast(hidden ? `${teamName}'s poster is back on the site` : `${teamName}'s poster is hidden from everyone`, "success");
      startDrawing(() => router.refresh());
    } catch {
      toast("Can't reach the server. Check the connection and try again.", "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div data-testid="poster-switch" className="flex flex-wrap items-center justify-between gap-3 rounded-card bg-surface px-4 py-3">
      <p className="min-w-0 flex-1 basis-48">
        {hidden ? "This poster is hidden from everyone, on every page. Only admins see this note." : "Everyone can see this poster."}
      </p>
      <Button variant={hidden ? "primary" : "quiet"} loading={busy} onClick={change}>
        {busy ? "Saving" : hidden ? "Show poster" : "Hide poster"}
      </Button>
    </div>
  );
}
