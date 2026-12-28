"use client";

import { useEffect, useRef, useState, type DragEvent } from "react";
import { addPictureAction } from "@/app/(public)/gallery/actions";
import { Button, Field, Input, StatusMessage, useToast } from "../ui";
import { cx } from "../ui/cx";
import { shrinkPicture, type ShrunkPicture } from "./shrink";

/** Chosen, made smaller, and waiting for "Add to gallery". */
interface Waiting extends ShrunkPicture {
  /** The picture's id in the gallery, so that sending it twice adds it once. */
  id: string;
  preview: string;
  caption: string;
  error: string | null;
}

/** From a phone's camera or library, or dropped on a laptop. Admins only; the server checks again. */
export function AddPictures({ onAdded }: { onAdded: () => void }) {
  const [waiting, setWaiting] = useState<Waiting[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const library = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const previews = useRef(new Set<string>());
  const toast = useToast();

  useEffect(() => {
    const urls = previews.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  async function choose(files: File[]) {
    if (files.length === 0 || busy) return;
    setProblem(null);
    const unread: string[] = [];
    // One at a time: a phone can run out of memory with several full-size photos open.
    for (const [i, file] of files.entries()) {
      setBusy(files.length === 1 ? "Making it smaller" : `Making ${i + 1} of ${files.length} smaller`);
      try {
        const picture = await shrinkPicture(file);
        const preview = URL.createObjectURL(picture.small);
        previews.current.add(preview);
        setWaiting((now) => [...now, { ...picture, id: newId(), preview, caption: "", error: null }]);
      } catch {
        unread.push(file.name);
      }
    }
    setBusy(null);
    if (unread.length > 0) setProblem(`We couldn't open ${unread.join(", ")}. Use a JPEG, PNG or WebP picture, or take a screenshot of it.`);
  }

  async function send() {
    if (busy || waiting.length === 0) return;
    setProblem(null);
    let added = 0;
    // One at a time, so a weak connection finishes some of them. Last first, because the gallery shows the newest first.
    const queue = [...waiting].reverse();
    for (const [i, p] of queue.entries()) {
      setBusy(queue.length === 1 ? "Adding" : `Adding ${i + 1} of ${queue.length}`);
      const form = new FormData();
      for (const name of ["id", "caption", "width", "height"] as const) form.set(name, String(p[name]));
      form.set("small", p.small, "small.jpg");
      form.set("large", p.large, "large.jpg");
      let error: string | null;
      try {
        const result = await addPictureAction(form);
        error = result.ok ? null : result.error;
      } catch {
        error = "This didn't upload. Check your connection and try again.";
      }
      if (error) setWaiting((now) => now.map((w) => (w.id === p.id ? { ...w, error } : w)));
      else {
        added++;
        drop(p);
      }
    }
    setBusy(null);
    if (added === 0) return;
    toast(added === 1 ? "Picture added" : `${added} pictures added`, "success");
    onAdded();
  }

  function drop(p: Waiting) {
    URL.revokeObjectURL(p.preview);
    previews.current.delete(p.preview);
    setWaiting((now) => now.filter((w) => w.id !== p.id));
  }
  const picked = (input: HTMLInputElement) => {
    const files = [...(input.files ?? [])];
    input.value = ""; // so the same file can be chosen again
    void choose(files);
  };
  const dropped = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    void choose([...e.dataTransfer.files]);
  };

  return (
    <section aria-labelledby="add-pictures" className="mb-7 grid gap-4 rounded-card bg-pale p-4 md:p-5">
      <h2 id="add-pictures" className="headline text-2xl">Add pictures</h2>
      <div onDrop={dropped} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        className={cx("rounded-card border-3 border-dashed border-royal px-4 py-7 text-center", over ? "bg-raised" : "bg-white")}>
        <input ref={library} type="file" accept="image/*" multiple className="sr-only" aria-label="Pictures" tabIndex={-1} onChange={(e) => picked(e.currentTarget)} />
        <input ref={camera} type="file" accept="image/*" capture="environment" className="sr-only" aria-label="Photo from the camera" tabIndex={-1} onChange={(e) => picked(e.currentTarget)} />
        <div className="flex flex-wrap justify-center gap-3">
          <Button disabled={busy !== null} onClick={() => library.current?.click()}>Choose pictures</Button>
          {/* Android's picture chooser has no camera in it. */}
          <Button variant="quiet" className="pointer-fine:hidden" disabled={busy !== null} onClick={() => camera.current?.click()}>Take a photo</Button>
        </div>
        <p className="mt-2 text-muted"><span className="pointer-coarse:hidden">Or drop them here. </span>They&apos;re made smaller before uploading.</p>
      </div>
      <p className="text-sm text-muted">Pictures are public on this site. Ask the people in them first.</p>
      {problem && <StatusMessage tone="error">{problem}</StatusMessage>}
      {waiting.length > 0 && (
        <ul className="grid gap-4" aria-label="Ready to add">
          {waiting.map((p) => (
            <li key={p.id} className="flex items-start gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element -- a local preview, not a file on the site */}
              <img src={p.preview} alt="" className="h-20 w-20 shrink-0 rounded-control bg-white object-contain" />
              <div className="min-w-0 flex-1">
                <Field label="Caption (optional)" error={p.error}>
                  {(props) => (
                    <Input {...props} value={p.caption} maxLength={120} disabled={busy !== null}
                      onChange={(e) => { const caption = e.target.value; setWaiting((now) => now.map((w) => (w.id === p.id ? { ...w, caption } : w))); }} />
                  )}
                </Field>
                <button type="button" disabled={busy !== null} onClick={() => drop(p)} className="min-h-tap text-royal underline underline-offset-4 disabled:opacity-50">Leave this one out</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <Button loading={busy !== null} disabled={waiting.length === 0 && busy === null} onClick={() => void send()}>
          {busy ?? (waiting.length > 1 ? `Add ${waiting.length} to gallery` : "Add to gallery")}
        </Button>
      </div>
      <p role="status" className="sr-only">{busy}</p>
    </section>
  );
}

/** `crypto.randomUUID` is missing when a phone opens the site over plain http, as in local testing. */
function newId(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const hex = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
