"use client";

import { backOut, easeIn, easeInOut, easeOut } from "motion";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { MatchEvent, Team } from "@/lib/types";
import { cx } from "../ui/cx";
import { eventMinute } from "../ui/labels";
import { animate, m, useMotionValue, useTransform } from "./m";
import { usePrefersReducedMotion } from "./reduced-motion";
import { clamp, ramp } from "./timeline";
import { useLatest } from "./use-latest";
import { useOncePerEvent } from "./use-once-per-event";

const LENGTH = 1.8;

export type Goal = {
  id: string;
  /** Which digit goes up. */
  side: "home" | "away";
  /** Big words on the band: "Goal!", "Penalty scored" or "Own goal". */
  headline: string;
  /** Who and when: "Arjun, 19'". */
  detail: string;
  /** Read out by screen readers. */
  spoken: string;
};

type NamedEvent = MatchEvent & { playerName?: string | null };

/** Null for anything that does not change the score. An own goal counts for the other side. */
type Times = Parameters<typeof eventMinute>[1];

export function toGoal(event: NamedEvent, home: Team, away: Team, match: Times): Goal | null {
  if (event.voided || !["goal", "penalty_goal", "own_goal"].includes(event.type)) return null;
  const own = event.type === "own_goal";
  const side = (event.teamId === home.id) !== own ? "home" : "away";
  const scoring = side === "home" ? home : away;
  const minute = eventMinute(event, match);
  const spokenMinute = `minute ${minute.replace("'", "").replace("+", " plus ")}`;
  const who = event.playerName;
  const headline = own ? "Own goal" : event.type === "penalty_goal" ? "Penalty scored" : "Goal!";
  // After an own goal the name alone would read as credit, so the team that gains is named too.
  const detail = own ? `${who ? `${who}, ` : ""}${minute}, for ${scoring.shortName}` : `${who ?? scoring.shortName}, ${minute}`;
  const by = who ? (own ? ` Own goal by ${who},` : event.type === "penalty_goal" ? ` Penalty scored by ${who},` : ` Scored by ${who},`) : own ? " Own goal," : event.type === "penalty_goal" ? " From a penalty," : " In";
  return { id: event.id, side, headline, detail, spoken: `Goal for ${scoring.name}.${by} ${spokenMinute}.` };
}

/** New goals of the match on screen, one at a time. `<GoalMoment {...useGoals(...)}>` is all a page needs. */
export function useGoals(events: readonly NamedEvent[], home: Team | null, away: Team | null, match: Times | null, ready: boolean, epoch = 0) {
  const goals = home && away && match ? events.flatMap((e) => toGoal(e, home, away, match) ?? []) : [];
  const arrived = useOncePerEvent(goals.map((g) => g.id), ready && !!home && !!away, epoch);
  const [played, setPlayed] = useState(0);
  // A goal undone before its turn has gone from the list, so it is passed over.
  const waiting = arrived.slice(played);
  const goal = waiting.map((id) => goals.find((g) => g.id === id)).find((g) => g !== undefined) ?? null;
  const onDone = () => {
    if (goal) setPlayed(arrived.indexOf(goal.id) + 1);
  };
  return { goal, onDone };
}

/** Turns a digit like the drum of a mechanical scoreboard: 0 faces you, 100 has gone over the top. */
const drum = (el: HTMLElement, height: number, angle: number) => {
  const r = height * 0.55;
  el.style.transform = `perspective(${height * 5}px) translateZ(${-r}px) rotateX(${angle}deg) translateZ(${r}px)`;
  el.style.opacity = String(clamp(1.15 - Math.abs(angle) / 85));
};

/**
 * Wrap a score in this. When `goal` changes, the number marked `data-side` for that team flips in, light crosses the
 * element marked `data-sweep` if there is one, and the scorer appears just below, over the rail, for the rest of the
 * 1.8 s. The score inside must already include the goal.
 */
export function GoalMoment({ goal, onDone, children, className }: { goal: Goal | null; onDone?: () => void; children: ReactNode; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const old = useRef<HTMLSpanElement>(null);
  const reduced = usePrefersReducedMotion();
  const t = useMotionValue(0);
  const done = useLatest(onDone);
  const id = goal?.id;
  const side = goal?.side;

  useEffect(() => {
    if (!id) return;
    const digit = reduced ? null : box.current?.querySelector<HTMLElement>(`[data-side="${side}"]`);
    const sweep = reduced ? null : box.current?.querySelector<HTMLElement>(`[data-sweep="${side}"]`);
    const gone = old.current;
    let height = 0;
    if (digit && gone && box.current) {
      const at = digit.getBoundingClientRect();
      const frame = box.current.getBoundingClientRect();
      const font = getComputedStyle(digit);
      height = at.height;
      gone.textContent = String(Math.max(0, Number(digit.textContent) - 1));
      Object.assign(gone.style, {
        left: `${at.left - frame.left}px`, top: `${at.top - frame.top}px`, minWidth: `${at.width}px`,
        fontSize: font.fontSize, fontWeight: font.fontWeight, lineHeight: font.lineHeight, color: font.color,
      });
    }
    const draw = (v: number) => {
      if (sweep) {
        sweep.style.transform = `translateX(${-110 + 220 * ramp(v, 0.05, 0.95, easeInOut)}%)`;
        sweep.style.opacity = v > 0 && v < 0.95 ? "0.85" : "0";
      }
      if (!digit || !gone) return;
      drum(digit, height, -100 * (1 - ramp(v, 0.28, 0.82, backOut)));
      drum(gone, height, 100 * ramp(v, 0.2, 0.6, easeInOut));
    };
    const tidy = () => {
      digit?.style.removeProperty("transform");
      digit?.style.removeProperty("opacity");
      sweep?.style.removeProperty("transform");
      sweep?.style.removeProperty("opacity");
      if (gone) gone.style.opacity = "0";
    };
    t.jump(0);
    draw(0);
    const controls = animate(t, LENGTH, {
      duration: LENGTH,
      ease: "linear",
      onUpdate: draw,
      onComplete: () => {
        tidy();
        done.current?.();
      },
    });
    return () => {
      controls.stop();
      tidy();
    };
  }, [id, side, reduced, t, done]);

  const nameY = useTransform(t, (v) => (reduced ? 0 : -14 * (1 - ramp(v, 0.42, 0.72, backOut))));
  const nameOpacity = useTransform(t, (v) => (reduced ? ramp(v, 0, 0.15) : ramp(v, 0.42, 0.56, easeOut)) - ramp(v, 1.6, LENGTH, easeIn));

  return (
    <div ref={box} className={cx("relative", className)}>
      {children}
      <span ref={old} aria-hidden className="figures pointer-events-none absolute z-1 text-center opacity-0" />
      {goal && (
        <m.div
          aria-hidden
          className="pointer-events-none absolute top-full left-1/2 z-10 w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 pt-2"
          style={{ y: nameY, opacity: nameOpacity }}
        >
          <span className="flex max-w-full flex-wrap items-baseline justify-center gap-x-2 rounded-control bg-lime px-4 py-1.5 text-center text-navy">
            <span className="headline text-xl">{goal.headline}</span>
            <span className="text-lg font-bold">{goal.detail}</span>
          </span>
        </m.div>
      )}
      <p role="status" className="sr-only">{goal?.spoken}</p>
    </div>
  );
}
