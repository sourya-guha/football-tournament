"use client";

import Image from "next/image";
import { useEffect, useRef, type PointerEvent, type ReactNode } from "react";
import { prefersReducedMotion } from "../motion/reduced-motion";
import { cx } from "../ui/cx";
import styles from "./awards.module.css";
import type { AwardInfo } from "./kinds";
import type { ShownAward } from "./types";

/**
 * One award's picture, name and winner. It tilts under a mouse or a sideways drag.
 * To open it in 3D, put a link to `/awards/${info.kind}` around `Card`'s content, and stop the click after a drag.
 */
export function TrophyCard({ info, award, fresh, big = false, children }: {
  info: AwardInfo;
  award: ShownAward | undefined;
  /** Announced just now: play the moment. */
  fresh: boolean;
  big?: boolean;
  /** Admin controls, under the picture. */
  children?: ReactNode;
}) {
  return (
    <article data-testid={`award-${info.kind}`}>
      <Card big={big} fresh={fresh}>
        <Image {...info.picture} alt="" unoptimized preload={big} draggable={false} />
        <div className={styles.words}>
          <h2 className={cx("font-headline leading-[1.02] font-extrabold", big ? "text-[clamp(2.375rem,6vw,4rem)]" : "text-[clamp(1.3125rem,2.6vw,1.6875rem)]")}>{info.name}</h2>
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

function Card({ big, fresh, children }: { big: boolean; fresh: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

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
    // `seen` is added outside React, so className must stay the same. That is why `fresh` is an attribute.
    <div ref={ref} className={cx(styles.card, big && styles.cup)} data-fresh={fresh || undefined}
      onPointerMove={tilt} onPointerLeave={flat} onPointerUp={flat} onPointerCancel={flat}>
      {children}
    </div>
  );
}
