"use client";

import { circOut } from "motion";
import Image from "next/image";
import { useEffect, useState } from "react";
import type { Team } from "@/lib/types";
import { cx } from "../ui/cx";
import { teamPaint } from "../ui/team-colours";
import { TeamShirt } from "../ui/team-name";
import styles from "./champion.module.css";
import { Confetti } from "./confetti";
import { animate, m, useMotionValue, useMotionValueEvent, useTransform } from "./m";
import { usePrefersReducedMotion } from "./reduced-motion";
import { ramp, shake } from "./timeline";
import { useLatest } from "./use-latest";

const LENGTH = 5;
const LAND = 0.55;

/**
 * The champions: the winner's cup, their name on their own colour, and one burst of confetti. Belongs on a `Stadium`.
 * With `play` it takes 5 s and stays; without it the finished screen shows at once, for anyone who opens the page later.
 */
export function ChampionMoment({
  team,
  play = true,
  onDone,
  headingLevel: Heading = "h2",
  className,
}: {
  team: Team;
  play?: boolean;
  onDone?: () => void;
  headingLevel?: "h1" | "h2";
  className?: string;
}) {
  const reduced = usePrefersReducedMotion();
  const still = !play || reduced;
  const t = useMotionValue(play ? 0 : LENGTH);
  const [burst, setBurst] = useState(false);
  const done = useLatest(onDone);
  const paint = teamPaint(team);

  useEffect(() => {
    if (still) {
      t.jump(LENGTH);
      if (play) done.current?.();
      return;
    }
    const controls = animate(t, LENGTH, { duration: LENGTH, ease: "linear", onComplete: () => done.current?.() });
    return () => controls.stop();
  }, [still, play, t, done]);

  useMotionValueEvent(t, "change", (v) => {
    if (!still && !burst && v >= LAND && v < 1.5) setBurst(true);
  });

  const cup = {
    scale: useTransform(t, (v) => 1 + 0.5 * (1 - ramp(v, 0, LAND, circOut)) + 0.02 * shake(v, LAND, 0.35)),
    opacity: useTransform(t, (v) => ramp(v, 0, 0.25)),
  };
  const label = useTransform(t, (v) => ramp(v, 0.7, 1));
  const slab = useTransform(t, (v) => ramp(v, 0.8, 1.2, circOut));
  const nameY = useTransform(t, (v) => `${120 * (1 - ramp(v, 1, 1.5, circOut))}%`);

  return (
    <section className={cx("relative flex flex-col items-center overflow-clip pb-4 text-center", className)}>
      {burst && !still && <Confetti colours={["#f5b82e", "#ffffff", "#4cc3ff", "#c6ff3d", ...(team.colour ? [team.colour] : [])]} />}
      <m.div style={cup}>
        <Image src="/trophies/winner-night.webp" width={960} height={1200} alt="" unoptimized preload className={cx("h-[clamp(240px,38svh,420px)] w-auto", styles.cup)} />
      </m.div>
      <m.p className="text-lg font-bold" style={{ opacity: label }}>
        Champions of the Boots &amp; Brotherhood Cup
      </m.p>
      <div className="relative mt-3 max-w-full px-8 py-3 text-team-ink md:px-14 md:py-4" style={paint.style}>
        <m.span
          aria-hidden style={{ scaleX: slab }}
          className="absolute inset-0 bg-team [clip-path:polygon(22px_0,100%_0,calc(100%-22px)_100%,0_100%)]"
        />
        <div className="relative flex items-center gap-3 overflow-clip md:gap-5">
          <m.span aria-hidden style={{ opacity: label }}><TeamShirt team={team} ground={paint.ground} size={64} className="size-10 md:size-16" /></m.span>
          <Heading className="headline min-w-0 pb-[0.08em] text-[clamp(2.25rem,8vw,5.5rem)] break-words">
            <m.span className="block" style={{ y: nameY }}>
              {team.name}
            </m.span>
          </Heading>
        </div>
      </div>
    </section>
  );
}
