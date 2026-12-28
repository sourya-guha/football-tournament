"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import type { GalleryPhoto } from "@/lib/types";
import { Button } from "../ui";
import { AddPictures } from "./add-pictures";
import { EditPicture } from "./edit-picture";
import styles from "./gallery.module.css";
import type { PublicGallery } from "./types";
import { useLatestGallery } from "./use-latest-gallery";
import { Viewer } from "./viewer";

/** `admin` only shows the controls. The server checks the account again for every change. */
export function GalleryView({ initial, admin }: { initial: PublicGallery; admin: boolean }) {
  const { photos, starters } = useLatestGallery(initial);
  const all = [...photos, ...starters];
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState<GalleryPhoto | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const router = useRouter();
  const refresh = useCallback(() => router.refresh(), [router]);
  const at = all.findIndex((p) => p.id === openId);

  /** The picture grows out of its own thumbnail, where the browser can do that. */
  function open(e: MouseEvent<HTMLButtonElement>, id: string) {
    const button = e.currentTarget;
    const thumbnail = button.querySelector("img");
    opener.current = button;
    if (!thumbnail || !document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return setOpenId(id);
    thumbnail.classList.add(styles.grow!);
    document.startViewTransition(() => {
      thumbnail.classList.remove(styles.grow!);
      flushSync(() => setOpenId(id));
    });
  }
  const close = useCallback(() => {
    setOpenId(null);
    opener.current?.focus();
  }, []);

  return (
    <>
      {admin && <AddPictures onAdded={refresh} />}
      <ul className={styles.grid} aria-label="Pictures">
        {all.map((p, i) => (
          <li key={p.id} className={styles.item}>
            <button type="button" className={styles.tile} onClick={(e) => open(e, p.id)} aria-label={p.caption ? `Open ${p.caption}` : `Open picture ${i + 1}`}>
              {/* Already small, so the optimiser would only cost quota. */}
              <Image src={p.smallUrl} alt="" width={p.width} height={p.height} unoptimized loading={i < 4 ? "eager" : "lazy"} />
              {p.caption && <span className={styles.caption}><span>{p.caption}</span></span>}
            </button>
            {admin && i < photos.length && (
              <Button variant="quiet" className="mt-2 w-full" onClick={() => setEditing(p)}>
                Edit<span className="sr-only"> {p.caption || `picture ${i + 1}`}</span>
              </Button>
            )}
          </li>
        ))}
      </ul>
      {openId !== null && <Viewer photos={all} at={at} onMove={(i) => setOpenId(all[i]!.id)} onClose={close} />}
      {editing && <EditPicture key={editing.id} photo={editing} onClose={() => setEditing(null)} onChanged={refresh} />}
    </>
  );
}
