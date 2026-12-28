"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CUPS, TROPHIES } from "../awards/kinds";
import { TrophyCard } from "../awards/trophy-card";
import type { PublicAwards } from "../awards/types";
import { useVersionChanged } from "../live/use-version-changed";

const SHOWN = [...CUPS, ...TROPHIES].slice(0, 4);
/** Older than this when scrolled into view, the winners are asked for again, in case the stream is down. */
const OLD_MS = 60_000;
/** The first answer after a change may still come from Vercel's cache, which this outlasts. */
const AGAIN_MS = 3000;

/** The winners, asked for again only while they are in view, so that a goal doesn't cost every phone a second request. */
function useAwardsInView(initial: PublicAwards) {
  const [awards, setAwards] = useState(initial);
  const box = useRef<HTMLDivElement>(null);
  const changed = useRef(() => {});
  useVersionChanged(() => changed.current());

  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const abort = new AbortController();
    let inView = false;
    let stale = false;
    let askedAt = Date.now();
    let again: ReturnType<typeof setTimeout> | undefined;
    const ask = async () => {
      askedAt = Date.now();
      try {
        const response = await fetch("/awards/latest", { credentials: "omit", signal: abort.signal });
        if (!response.ok) return;
        const latest = (await response.json()) as PublicAwards;
        setAwards((now) => (latest.madeAt > now.madeAt ? latest : now));
      } catch {
        // Offline, or the page is closing. The Awards page has them all.
      }
    };
    const refresh = () => {
      stale = false;
      void ask();
      clearTimeout(again);
      again = setTimeout(ask, AGAIN_MS);
    };
    changed.current = () => {
      stale = true;
      if (inView) refresh();
    };
    const observer = new IntersectionObserver((entries) => {
      inView = entries.at(-1)?.isIntersecting ?? false;
      if (inView && (stale || Date.now() - askedAt > OLD_MS)) refresh();
    });
    observer.observe(el);
    return () => {
      changed.current = () => {};
      clearTimeout(again);
      abort.abort();
      observer.disconnect();
    };
  }, []);

  return { awards: awards.awards, box };
}

/** The first four trophies, with their winners once announced. */
export function TrophyRow({ initial }: { initial: PublicAwards }) {
  const { awards, box } = useAwardsInView(initial);
  const downAt = useRef(0);
  return (
    <section aria-labelledby="trophies-title" className="py-10 md:py-16">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6">
        <h2 id="trophies-title" className="headline text-section">What they&apos;re playing for</h2>
        <Link href="/awards" className="inline-flex min-h-tap items-center font-bold text-accent underline underline-offset-4">All awards</Link>
      </div>
      <div ref={box} className="grid grid-cols-2 gap-3.5 md:grid-cols-4 md:gap-5">
        {SHOWN.map((info) => (
          <Link
            key={info.kind} href="/awards" draggable={false} className="press block rounded-card"
            onPointerDown={(e) => { downAt.current = e.clientX; }}
            // Dragging tilts the picture, and must not open the page.
            onClick={(e) => { if (e.detail > 0 && Math.abs(e.clientX - downAt.current) > 8) e.preventDefault(); }}
          >
            <TrophyCard info={info} award={awards.find((a) => a.kind === info.kind)} fresh={false} />
          </Link>
        ))}
      </div>
    </section>
  );
}
