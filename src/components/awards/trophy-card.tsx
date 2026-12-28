"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, type PointerEvent, type ReactNode } from "react";
import type { AwardKind } from "@/lib/types";
import { prefersReducedMotion } from "../motion/reduced-motion";
import { trophyHref } from "../trophies/order";
import { cx } from "../ui/cx";
import styles from "./awards.module.css";
import type { AwardInfo } from "./kinds";
import type { ShownAward } from "./types";

/** Moved further than this, in px, it was a drag and not a click. */
const DRAG_PX = 8;

/** One award's picture, name and winner, leading to the trophy in 3D. It tilts under a mouse or a sideways drag. */
export function TrophyCard({ info, award, fresh, big = false, heading: Heading = "h2", children }: {
  info: AwardInfo;
  award: ShownAward | undefined;
  /** Announced just now: play the moment. */
  fresh: boolean;
  big?: boolean;
  /** One level below the heading above the cards. */
  heading?: "h2" | "h3";
  /** Admin controls, under the picture and outside the link. */
  children?: ReactNode;
}) {
  return (
    <article data-testid={`award-${info.kind}`}>
      <Card kind={info.kind} big={big} fresh={fresh}>
        <Image {...info.picture} alt="" unoptimized preload={big} draggable={false} />
        <p className={styles.open}><span className={big ? undefined : "sr-only"}>Open in</span> 3D</p>
        <div className={styles.words}>
          <Heading className={cx("font-headline leading-[1.02] font-extrabold", big ? "text-[clamp(2.375rem,6vw,4rem)]" : "text-[clamp(1.3125rem,2.6vw,1.6875rem)]")}>{info.name}</Heading>
          {award ? (
            <div key={award.id} className={cx(styles.name, "leading-tight", big && "text-lg")}>
              <p className="font-bold text-trophy">{award.winner}</p>
              {award.detail && <p>{award.detail}</p>}
            </div>
          ) : (
            <p className={cx("leading-tight", big && "text-lg")}>To be announced</p>
          )}
        </div>
      </Card>
      {children}
    </article>
  );
}

function Card({ kind, big, fresh, children }: { kind: AwardKind; big: boolean; fresh: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const down = useRef({ x: 0, y: 0 });

  // On a phone the picture shines once, when it scrolls into view.
  useEffect(() => {
    const card = ref.current;
    if (!card || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      card.classList.add(styles.seen!);
      observer.disconnect();
    }, { threshold: 0.15 });
    observer.observe(card);
    return () => observer.disconnect();
  }, []);

  function tilt(e: PointerEvent<HTMLDivElement>) {
    if (prefersReducedMotion()) return;
    const box = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--ry", `${((e.clientX - box.left) / box.width - 0.5) * 16}deg`);
    e.currentTarget.style.setProperty("--rx", `${(0.5 - (e.clientY - box.top) / box.height) * 12}deg`);
  }
  function flat(e: PointerEvent<HTMLDivElement>) {
    if (e.type === "pointerup" && e.pointerType === "mouse") return; // still over it
    e.currentTarget.style.removeProperty("--rx");
    e.currentTarget.style.removeProperty("--ry");
  }

  return (
    <Link
      href={trophyHref(kind)} draggable={false} className="press block rounded-card"
      onPointerDown={(e) => { down.current = { x: e.clientX, y: e.clientY }; }}
      // Dragging tilts the picture, and must not open the page. `detail` is 0 for the keyboard.
      onClick={(e) => { if (e.detail > 0 && Math.hypot(e.clientX - down.current.x, e.clientY - down.current.y) > DRAG_PX) e.preventDefault(); }}
    >
      {/* `seen` is added outside React, so className must stay the same. That is why `fresh` is an attribute. */}
      <div ref={ref} className={cx(styles.card, big && styles.cup)} data-fresh={fresh || undefined}
        onPointerMove={tilt} onPointerLeave={flat} onPointerUp={flat} onPointerCancel={flat}>
        {children}
      </div>
    </Link>
  );
}
