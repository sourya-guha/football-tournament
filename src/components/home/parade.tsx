"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type RefObject } from "react";
import type { Match } from "@/lib/types";
import { usePrefersReducedMotion } from "../motion/reduced-motion";
import { useHydrated } from "../motion/use-hydrated";
import { cx } from "../ui/cx";
import { formatKickoff, matchLabel } from "../ui/labels";
import { LiveBadge } from "../ui/live-badge";
import { teamPaint } from "../ui/team-colours";
import { TeamShirt } from "../ui/team-name";
import { expectedAt, inOrder, isLive, shootoutOf, sidesOf, type DayData } from "../views/helpers";
import styles from "./parade.module.css";

/** One card goes by in this time, at any screen size. */
const PACE_MS = 7000;
/** Copies of the last matches before the first, and of the first after the last, so neither end is ever seen. */
const LEAD = 3;
const TAIL = 9;

/** The live match, or the next one. After the day it starts from the first. */
const startIndex = (matches: Match[]) => {
  const live = matches.findIndex(isLive);
  return Math.max(0, live >= 0 ? live : matches.findIndex((m) => m.status === "scheduled"));
};

const wrap = (n: number, size: number) => ((n % size) + size) % size;

/**
 * Every match as a large card in its two teams' colours. The row moves left without stopping. It waits out of view and under a mouse
 * or the keyboard, follows a finger, and has a Pause button. With reduced motion it is a plain row to swipe.
 */
export function Parade({ day }: { day: DayData }) {
  const matches = inOrder(day.matches);
  const count = matches.length;
  const start = startIndex(matches);
  const reduced = usePrefersReducedMotion();
  const moving = useHydrated() && !reduced && count > 0;
  const [paused, setPaused] = useState(false);
  const row = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const hand = useParade({ row, track, moving, paused, count, start });

  if (count === 0) return null;
  const linkClass = "inline-flex min-h-tap items-center font-bold text-accent underline underline-offset-4";
  const card = (match: Match, copy?: string) => <Card key={copy ? `${copy}-${match.id}` : match.id} match={match} day={day} copy={copy !== undefined} />;
  return (
    <section aria-labelledby="matches-title" className="night page-bleed pt-10 pb-10 md:pt-16 md:pb-16">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6">
        <h2 id="matches-title" className="headline text-section">All {count} matches</h2>
        <div className="flex gap-6">
          {moving && (
            <button type="button" onClick={() => setPaused(!paused)} aria-label={paused ? "Play the moving matches" : "Pause the moving matches"} className={linkClass}>
              {paused ? "Play" : "Pause"}
            </button>
          )}
          <Link href="/matches" className={linkClass}>Full day</Link>
        </div>
      </div>
      <div
        ref={row} role="group" aria-label="Matches" data-testid="parade" data-moving={moving || undefined}
        className={cx("page-bleed py-2", styles.row)} {...hand}
      >
        <div ref={track} className={styles.track}>
          {moving && matches.slice(-LEAD).map((m) => card(m, "before"))}
          {matches.map((m) => card(m))}
          {moving && Array.from({ length: TAIL }, (_, i) => matches[i % count]!).map((m, i) => card(m, `after${Math.floor(i / count)}`))}
        </div>
      </div>
    </section>
  );
}

/**
 * Moves the track with one endless animation that belongs to the element, not to React: live updates redraw the
 * cards and never touch it.
 */
function useParade({ row, track, moving, paused, count, start }: {
  row: RefObject<HTMLDivElement | null>;
  track: RefObject<HTMLDivElement | null>;
  moving: boolean;
  paused: boolean;
  count: number;
  start: number;
}) {
  const run = useRef<Animation | null>(null);
  const first = useRef(start);
  const holds = useRef({ paused, away: false, mouse: false, finger: false, focus: false });
  const drag = useRef({ from: 0, at: 0, moved: false });
  const total = count * PACE_MS;

  const update = () => {
    const h = holds.current;
    if (h.paused || h.away || h.mouse || h.finger || h.focus) run.current?.pause();
    else run.current?.play();
  };

  // Before the browser paints: the copies in front would push the row aside for a frame.
  useLayoutEffect(() => {
    const box = row.current;
    const el = track.current;
    if (!box || !el) return;
    if (!moving) {
      const card = el.children[first.current] as HTMLElement | undefined;
      if (card) box.scrollLeft = card.offsetLeft - (el.firstElementChild as HTMLElement).offsetLeft;
      return;
    }
    if (typeof el.animate !== "function") return;
    box.scrollLeft = 0;
    const cards = LEAD + count + TAIL;
    const at = (index: number) => ({ transform: `translateX(${(-100 * index) / cards}%)` });
    const animation = el.animate([at(LEAD), at(LEAD + count)], { duration: total, iterations: Infinity });
    animation.currentTime = first.current * PACE_MS;
    run.current = animation;
    // It waits while out of view, so that the live match is the first card anyone sees.
    const hold = holds.current;
    let seen: IntersectionObserver | undefined;
    if (typeof IntersectionObserver !== "undefined") {
      hold.away = true;
      seen = new IntersectionObserver((entries) => {
        // On a busy phone several come at once, and only the last is true now.
        hold.away = !entries.at(-1)?.isIntersecting;
        update();
      });
      seen.observe(box);
    }
    update();
    return () => {
      seen?.disconnect();
      hold.away = false;
      // Where it was, in case it starts again.
      first.current = Math.floor(wrap(Number(animation.currentTime), total) / PACE_MS);
      animation.cancel();
      run.current = null;
    };
  }, [row, track, moving, count, total]);

  useEffect(() => {
    holds.current.paused = paused;
    update();
  }, [paused]);

  if (!moving) {
    return {
      /** Browsers leave a card where it is when only its edge shows. */
      onFocus(e: React.FocusEvent) {
        if (e.target.matches(":focus-visible")) e.target.scrollIntoView({ inline: "center", block: "nearest" });
      },
    };
  }
  const release = () => {
    holds.current.finger = false;
    update();
  };
  return {
    onPointerEnter(e: PointerEvent) {
      if (e.pointerType !== "mouse") return;
      holds.current.mouse = true;
      update();
    },
    onPointerLeave() {
      holds.current.mouse = false;
      update();
    },
    onPointerDown(e: PointerEvent) {
      if (e.button !== 0 || !e.isPrimary) return;
      drag.current = { from: e.clientX, at: e.clientX, moved: false };
      holds.current.finger = true;
      update();
      const move = (m: globalThis.PointerEvent) => {
        const animation = run.current;
        const card = track.current?.firstElementChild as HTMLElement | null | undefined;
        if (!m.isPrimary || !animation || !card) return;
        if (Math.abs(m.clientX - drag.current.from) > 8) drag.current.moved = true;
        const step = (card.nextElementSibling as HTMLElement).offsetLeft - card.offsetLeft;
        animation.currentTime = wrap(Number(animation.currentTime) - ((m.clientX - drag.current.at) / step) * PACE_MS, total);
        drag.current.at = m.clientX;
      };
      const end = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", end);
        window.removeEventListener("pointercancel", end);
        release();
      };
      // On the window: the finger may leave the row before it lifts.
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", end);
      window.addEventListener("pointercancel", end);
    },
    onDragStart: (e: React.DragEvent) => e.preventDefault(),
    /** A swipe must not open a match. */
    onClickCapture(e: React.MouseEvent) {
      if (!drag.current.moved) return;
      drag.current.moved = false;
      e.preventDefault();
      e.stopPropagation();
    },
    onFocus(e: React.FocusEvent) {
      const index = [...(track.current?.children ?? [])].indexOf(e.target) - LEAD;
      if (!run.current || index < 0 || index >= count || !e.target.matches(":focus-visible")) return;
      holds.current.focus = true;
      run.current.currentTime = index * PACE_MS;
      update();
    },
    onBlur() {
      holds.current.focus = false;
      update();
    },
    /** The browser scrolls to whatever gets the focus, but here only the animation may move the row. */
    onScroll(e: React.UIEvent<HTMLElement>) {
      e.currentTarget.scrollLeft = 0;
    },
  };
}

function Card({ match, day, copy }: { match: Match; day: DayData; /** Looks the same, but only the original is read out or reached by keyboard. */ copy: boolean }) {
  const { home, away, homePlaceholder, awayPlaceholder } = sidesOf(match, day);
  const paint = { home: teamPaint(home, "#1657e0"), away: teamPaint(away, "#0d2659") };
  const live = isLive(match);
  const score = day.scores[match.id];
  const kicks = shootoutOf(score);
  const played = live || match.status === "finished";
  const time = formatKickoff(expectedAt(match, day.schedule));
  const result = `${score?.home ?? 0}\u2013${score?.away ?? 0}`;
  const name = `${matchLabel(match)}, ${home?.name ?? homePlaceholder} v ${away?.name ?? awayPlaceholder}, `
    + (live ? `live, ${result}` : played ? `${result}${kicks ? `, ${kicks.home}\u2013${kicks.away} on penalties` : ""}` : time);
  const side = "headline flex min-w-0 flex-col gap-2.5 pb-4 text-[clamp(1.4375rem,2.2vw,1.8125rem)] break-words";
  const shirt = "h-auto w-[clamp(64px,9vh,92px)]";
  return (
    <Link
      href={`/matches/${match.id}`} draggable={false} data-live={live || undefined} className={styles.card}
      style={{ "--home": paint.home.colour, "--away": paint.away.colour } as React.CSSProperties}
      {...(copy && { "aria-hidden": true, tabIndex: -1, prefetch: false })}
    >
      <span className="sr-only">{name}</span>
      <span aria-hidden className={cx(side, "pr-3.5 pl-4.5")} style={{ color: paint.home.ink }}>
        {home && <TeamShirt team={home} ground={paint.home.ground} size={92} className={shirt} />}
        {home?.name ?? homePlaceholder}
      </span>
      <span aria-hidden className={cx(side, "items-end pr-4.5 pl-3.5 text-right")} style={{ color: paint.away.ink }}>
        {away && <TeamShirt team={away} ground={paint.away.ground} size={92} className={shirt} />}
        {away?.name ?? awayPlaceholder}
      </span>
      <span aria-hidden className="day absolute top-0 left-1/2 flex min-w-28 -translate-x-1/2 flex-col items-center rounded-b-card px-3.5 pt-2 pb-1.5 whitespace-nowrap">
        <span className="figures text-[1.8125rem] leading-none">{played ? result : time}</span>
        <span className="mt-1 flex items-center gap-2 text-sm font-semibold text-muted">
          {live && <LiveBadge className="text-sm" />}
          {matchLabel(match)}
        </span>
      </span>
    </Link>
  );
}
