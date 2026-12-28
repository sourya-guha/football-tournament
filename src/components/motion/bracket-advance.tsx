"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { prefersReducedMotion } from "./reduced-motion";
import { useLatest } from "./use-latest";

const LENGTH = 960;
const STAGGER = 120;

export type BracketMove = {
  /** Unique per qualification, for example `q1-home-4`. */
  id: string;
  /** `data-bracket-place` of the slot the team has reached. Its name must already be drawn there. */
  to: string;
  /** `data-bracket-place` it sets off from. Without one it comes in from the left. */
  from?: string;
  /** Read out by screen readers: "Gooners FC go through to Qualifier 2." */
  message: string;
};

const find = (root: HTMLElement, place: string) =>
  [...root.querySelectorAll<HTMLElement>("[data-bracket-place]")].find((el) => el.dataset.bracketPlace === place && el.offsetParent) ?? null;

/**
 * Wrap the bracket (and the table, if names should travel from it) in this and mark each place with `data-bracket-place`.
 * When `moves` brings new ids, each name travels from its old place to its new one: two names take 1.1 s.
 */
export function BracketAdvance({ moves, onDone, children, className }: { moves: BracketMove[]; onDone?: () => void; children: ReactNode; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const latest = useLatest({ moves, onDone });
  const key = moves.map((move) => move.id).join("|");

  useEffect(() => {
    const root = box.current;
    if (!root || !key) return;
    const running: Animation[] = [];
    if (!prefersReducedMotion()) {
      for (const [i, move] of latest.current.moves.entries()) {
        const target = find(root, move.to);
        if (!target || typeof target.animate !== "function") continue;
        const end = target.getBoundingClientRect();
        const start = move.from ? find(root, move.from)?.getBoundingClientRect() : undefined;
        const dx = start ? start.left - end.left : -40;
        const dy = start ? start.top - end.top : 0;
        // A shallow arc: the name lifts, crosses, then drops into place.
        const lift = start ? Math.min(28, Math.hypot(dx, dy) * 0.12) : 0;
        const base = { position: "relative", zIndex: 5 };
        running.push(
          target.animate(
            [
              { ...base, transform: `translate(${dx}px, ${dy}px)`, opacity: start ? 1 : 0, easing: "cubic-bezier(0.5, 0, 0.6, 0.9)" },
              { ...base, transform: `translate(${dx * 0.45}px, ${dy * 0.45 - lift}px) scale(1.06)`, opacity: 1, offset: 0.5, easing: "cubic-bezier(0.2, 0.4, 0.2, 1)" },
              { ...base, transform: "none", opacity: 1 },
            ],
            { duration: LENGTH, delay: i * STAGGER, fill: "backwards" },
          ),
        );
      }
    }
    let live = true;
    void Promise.allSettled(running.map((a) => a.finished)).then(() => {
      if (live) latest.current.onDone?.();
    });
    return () => {
      live = false;
      for (const a of running) a.cancel();
    };
  }, [key, latest]);

  return (
    <div ref={box} className={className}>
      {children}
      <p role="status" className="sr-only">
        {moves.map((move) => move.message).join(" ")}
      </p>
    </div>
  );
}
