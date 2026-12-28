"use client";

import Image from "next/image";
import { useState } from "react";
import { deletePictureAction, editCaptionAction } from "@/app/(public)/gallery/actions";
import type { ServerResult } from "@/lib/server/errors";
import type { GalleryPhoto } from "@/lib/types";
import { Button, Field, Input, Sheet, StatusMessage, useToast } from "../ui";

/** Change the caption or delete. Admins only; the server checks again. */
export function EditPicture({ photo, onClose, onChanged }: { photo: GalleryPhoto; onClose: () => void; onChanged: () => void }) {
  const [caption, setCaption] = useState(photo.caption);
  const [busy, setBusy] = useState<"save" | "delete" | null>(null);
  const [sure, setSure] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  async function change(kind: "save" | "delete", work: () => Promise<ServerResult<unknown>>, done: string) {
    if (busy) return;
    setBusy(kind);
    setError(null);
    try {
      const result = await work();
      if (!result.ok) {
        if (result.code === "picture_not_found") onChanged();
        return setError(result.error);
      }
      toast(done, "success");
      onChanged();
      onClose();
    } catch {
      setError("Can't reach the server. Check the connection and try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <Sheet open onClose={onClose} title="Edit picture" footer={(
      <>
        <Button type="submit" form="edit-picture" loading={busy === "save"} disabled={busy === "delete"}>{busy === "save" ? "Saving" : "Save caption"}</Button>
        <Button variant={sure ? "danger" : "quiet"} loading={busy === "delete"} disabled={busy === "save"} onBlur={() => setSure(false)}
          onClick={() => (sure ? void change("delete", () => deletePictureAction({ id: photo.id }), "Picture deleted") : setSure(true))}>
          {busy === "delete" ? "Deleting" : sure ? "Delete for everyone" : "Delete"}
        </Button>
      </>
    )}>
      <form id="edit-picture" className="flex flex-col gap-4" onSubmit={(e) => {
        e.preventDefault();
        void change("save", () => editCaptionAction({ id: photo.id, caption }), "Caption saved");
      }}>
        {error && <StatusMessage tone="error">{error}</StatusMessage>}
        <Image src={photo.smallUrl} alt="" width={photo.width} height={photo.height} unoptimized className="h-auto max-h-60 w-auto max-w-full self-start rounded-card" />
        <Field label="Caption (optional)">
          {(p) => <Input {...p} value={caption} maxLength={120} onChange={(e) => setCaption(e.target.value)} />}
        </Field>
      </form>
    </Sheet>
  );
}
