"use client";

import Image from "next/image";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import type { GalleryPhoto } from "@/lib/types";
import { Icon } from "../ui";
import { cx } from "../ui/cx";
import styles from "./gallery.module.css";

const BUTTON = "press inline-flex min-h-tap min-w-tap items-center justify-center rounded-control bg-lime px-4 font-bold text-navy";
/** How far a finger must move, in px, to turn the page. */
const SWIPE = 50;

/** One picture, large. The browser keeps the keyboard inside an open modal dialog. */
export function Viewer({ photos, at, onMove, onClose }: {
  photos: GalleryPhoto[];
  /** -1 if the picture was deleted while open. */
  at: number;
  onMove: (index: number) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const photo = photos[at];
  const move = (by: number) => onMove((at + by + photos.length) % photos.length);

  useLayoutEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  useEffect(() => {
    if (!photo) dialog.current?.close();
  }, [photo]);

  const shift = (px: number) => {
    if (stage.current) stage.current.style.transform = px ? `translateX(${px}px)` : "";
  };
  function start(e: PointerEvent) {
    // While zoomed in, a finger looks around the picture instead.
    if (e.pointerType === "mouse" || !e.isPrimary || (window.visualViewport?.scale ?? 1) > 1.05) {
      drag.current = null;
      return shift(0);
    }
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  }
  function follow(e: PointerEvent) {
    if (drag.current?.id === e.pointerId) shift(e.clientX - drag.current.x);
  }
  function end(e: PointerEvent) {
    const from = drag.current;
    if (from?.id !== e.pointerId) return;
    drag.current = null;
    shift(0);
    const dx = e.clientX - from.x;
    if (e.type === "pointerup" && Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(e.clientY - from.y)) move(dx < 0 ? 1 : -1);
  }
  function key(e: KeyboardEvent) {
    if (!photo || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "ArrowRight") move(1);
    if (e.key === "ArrowLeft") move(-1);
  }

  return (
    <dialog ref={dialog} className={cx(styles.viewer, "night")} aria-label="Picture" onClose={onClose} onKeyDown={key}
      onClick={(e) => (e.target === e.currentTarget || e.target === stage.current) && dialog.current?.close()}>
      {photo && (
        <>
          <div ref={stage} className={styles.stage} onPointerDown={start} onPointerMove={follow} onPointerUp={end} onPointerCancel={end}>
            <Image
              key={photo.id} src={failed === photo.id ? photo.smallUrl : photo.largeUrl} alt={photo.caption || `Picture ${at + 1}`}
              width={photo.width} height={photo.height} unoptimized loading="eager" draggable={false}
              onError={() => setFailed(photo.id)} className={cx(styles.picture, styles.grow)}
              style={{ "--shape": photo.width / photo.height, "--full": `${photo.width}px`, "--small": `url("${photo.smallUrl}")` } as CSSProperties}
            />
          </div>
          <div className="flex items-center gap-2 pt-3">
            <button type="button" className={BUTTON} onClick={() => move(-1)}><span className="rotate-180"><Icon name="arrow" title="Previous picture" /></span></button>
            <div className="min-w-0 flex-1 text-center" aria-live="polite">
              {photo.caption && <p className="font-bold wrap-anywhere">{photo.caption}</p>}
              <p className="text-sm text-muted">{at + 1} of {photos.length}</p>
              {failed === photo.id && <p className="text-sm">The full picture didn&apos;t load. This is the small one.</p>}
            </div>
            <button type="button" className={BUTTON} onClick={() => move(1)}><Icon name="arrow" title="Next picture" /></button>
            <button type="button" className={BUTTON} onClick={() => dialog.current?.close()}>Close</button>
          </div>
        </>
      )}
    </dialog>
  );
}
