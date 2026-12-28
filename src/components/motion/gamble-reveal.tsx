"use client";

import { backOut, circOut, easeIn, easeInOut, easeOut } from "motion";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { Pick, Team } from "@/lib/types";
import { cx } from "../ui/cx";
import { Button } from "../ui/button";
import {
  CARD, CardBack, CardFront, ENVELOPE, EnvelopeBack, EnvelopePocket, FlapInside, FlapOutside, SCENE, SEAL_AT, TurningCard, pickText,
} from "./envelope";
import { animate, m, useMotionValue, useMotionValueEvent, useTransform, type MotionValue } from "./m";
import { prefersReducedMotion } from "./reduced-motion";
import { clamp, ramp, shake } from "./timeline";
import { useLatest } from "./use-latest";
import { BreakingSeal, SealDefs, SealShadow, UnbrokenSeal } from "./wax-seal";

export type RevealedGamble = { id: string; team: Team; pick: Pick };

/** Seconds, within one gamble. */
const EACH = 3.5;
const CRACK = 0.42;
const BURST = 1;
const FLAP = [1.1, 1.72] as const;
const RISE = [1.5, 2.2] as const;
const TURN = [2.12, 2.72] as const;
const LAND = [2.62, 3.05] as const;
/** On phones both cards come together at the end. */
const GATHER = 0.6;

/** Far enough sideways to be out of the stage. */
const AWAY = 340;

const WIDE = 640;

type Layout = { wide: boolean; scale: number; count: number };

/** Where the scene box sits in the stage, and how tall the stage is, before scaling. */
const stack = ({ wide, count }: Layout) => !wide && count > 1;
const stageHeight = (layout: Layout) => (stack(layout) ? 450 : SCENE.height);
const sceneTop = (layout: Layout, index: number) => (stack(layout) ? 30 + index * 50 : 0);

function EnvelopeScene({ gamble, index, clock, layout }: { gamble: RevealedGamble; index: number; clock: MotionValue<number>; layout: Layout }) {
  const id = useId();
  const stacked = stack(layout);
  const last = index === layout.count - 1;
  const t = useTransform(clock, (v) => clamp(v - index * EACH, 0, EACH));

  // Leaving and arriving happen only on phones, where there is room for one envelope at a time.
  const leaveAt = (index + 1) * EACH;
  const leave = (v: number) => (stacked ? ramp(v, leaveAt, leaveAt + 0.35, easeIn) : 0);
  const arrive = (v: number) => (stacked && index > 0 ? ramp(v, index * EACH + 0.1, index * EACH + 0.45, circOut) : 1);

  const restY = (v: number) => -86 - 6 * ramp(v, 0, 0.35, easeOut) * (1 - ramp(v, 0.95, 1.1)) + 66 * ramp(v, 1.45, 2.2);
  const envelope = {
    x: useTransform(clock, (v) => AWAY * (1 - arrive(v)) - (last ? 0 : AWAY * leave(v))),
    y: useTransform(clock, (v) => {
      const local = clamp(v - index * EACH, 0, EACH);
      return restY(local) + 2.5 * shake(local, BURST) + (last ? 50 * leave(v) : 0);
    }),
    rotate: useTransform(t, (v) => 0.9 * shake(v, CRACK) - 1.3 * shake(v, CRACK + 0.3) + 0.8 * shake(v, BURST, 0.4)),
    opacity: useTransform(clock, (v) => (last ? 1 - leave(v) : 1)),
  };
  const flap = useTransform(t, (v) => 180 * ramp(v, ...FLAP, easeInOut));
  const sealShadow = useTransform(t, (v) => 1 - ramp(v, BURST, BURST + 0.08));

  const card = {
    y: useTransform(t, (v) => restY(v) - 174 * ramp(v, ...RISE) + 56 * ramp(v, ...LAND, backOut)),
    scale: useTransform(t, (v) => 1 + 0.1 * ramp(v, RISE[1] - 0.1, TURN[1]) - 0.1 * ramp(v, ...LAND)),
    rotate: useTransform(t, (v) => (index % 2 ? 1.5 : -1.5) * ramp(v, ...LAND, easeOut)),
  };
  const turn = useTransform(t, (v) => 180 * ramp(v, ...TURN));
  // Behind the folds while it rises; in front once it is clear of them.
  const zIndex = useTransform(t, (v) => (v < RISE[1] ? 1 : 3));
  const cardShadow = useTransform(t, (v) => ramp(v, ...LAND, easeIn));

  // From its place over the envelope: up out of the way, then into the final pair.
  const place = {
    y: useTransform(clock, (v) => {
      if (!stacked) return 0;
      const over = 134 + sceneTop(layout, index);
      const parked = last ? over : 52;
      const final = 225 + (last ? 85 : -85);
      const end = layout.count * EACH;
      return (parked - over) * ramp(v, leaveAt, leaveAt + 0.45) + (final - parked) * ramp(v, end, end + GATHER);
    }),
    scale: useTransform(clock, (v) => {
      if (!stacked || last) return 1;
      const end = layout.count * EACH;
      return 1 - 0.4 * ramp(v, leaveAt, leaveAt + 0.45) + 0.4 * ramp(v, end, end + GATHER);
    }),
    x: useTransform(clock, (v) => AWAY * (1 - arrive(v))),
  };

  const group = "absolute inset-0";
  return (
    <div className="absolute" style={{ width: SCENE.width, height: SCENE.height, top: sceneTop(layout, index), left: layout.wide && layout.count > 1 ? index * 330 : 0 }}>
      <SealDefs id={id} />
      <m.div className={group} style={envelope}>
        <FlapInside id={id} angle={flap} />
        <EnvelopeBack id={id} />
      </m.div>
      <m.div className="absolute" style={{ ...place, zIndex, left: CARD.left, top: CARD.top, width: CARD.width, height: CARD.height }}>
        <m.div className={group} style={card}>
          <m.div className={`${group} translate-y-2 rounded-control bg-navy`} style={{ opacity: useTransform(cardShadow, (o) => o * 0.45) }} />
          <TurningCard angle={turn} back={<CardBack />} front={<CardFront team={gamble.team} pick={gamble.pick} />} />
        </m.div>
      </m.div>
      <m.div className={`${group} z-2`} style={envelope}>
        <EnvelopePocket id={id} name={gamble.team.name} />
        <FlapOutside id={id} angle={flap}>
          <Seal>
            <SealShadow opacity={sealShadow} />
            <BreakingSeal stuck id={id} t={t} crack={CRACK} burst={BURST} />
          </Seal>
        </FlapOutside>
        <Seal offset={ENVELOPE.top}>
          <BreakingSeal stuck={false} id={id} t={t} crack={CRACK} burst={BURST} />
          <UnbrokenSeal id={id} t={t} crack={CRACK} />
        </Seal>
      </m.div>
    </div>
  );
}

function Seal({ offset = 0, children }: { offset?: number; children: React.ReactNode }) {
  return (
    <div className="absolute size-[92px]" style={{ left: SEAL_AT.left, top: SEAL_AT.top + offset }}>
      {children}
    </div>
  );
}

/**
 * The half-time gamble opening: 3.5 s for each envelope, one after the other. A gamble added to the list
 * while this is on screen opens next. The cards stay on show at the end, so leave it mounted as long as you like.
 */
export function GambleReveal({
  gambles,
  onDone,
  autoPlay = true,
  className,
}: {
  /** One or two, in the order they should open. Use ids from `gambleId`. */
  gambles: RevealedGamble[];
  /** Called when the last card is showing, whether it played or was skipped. */
  onDone?: () => void;
  /** With false the envelopes wait, sealed, behind an "Open" button. */
  autoPlay?: boolean;
  className?: string;
}) {
  const shown = gambles.slice(0, 2);
  const count = shown.length;
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ wide: false, scale: 1 });
  const [started, setStarted] = useState(autoPlay);
  const [opened, setOpened] = useState(0);
  const [finishedAt, setFinishedAt] = useState(-1);
  const clock = useMotionValue(0);
  const controls = useRef<ReturnType<typeof animate> | null>(null);
  const done = useLatest(onDone);
  const layout: Layout = { ...size, count };
  const end = count * EACH + (stack(layout) ? GATHER : 0);
  const finished = started && finishedAt === count;

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const width = el.clientWidth;
      const wide = width >= WIDE;
      setSize({ wide, scale: wide ? Math.min(1.25, width / 640) : Math.min(1.1, (width || 300) / 296) });
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const play = useCallback(
    (from: number) => {
      controls.current?.stop();
      const finish = () => {
        setOpened(count);
        setFinishedAt(count);
        done.current?.();
      };
      if (from >= end || prefersReducedMotion()) {
        clock.jump(end);
        finish();
        return;
      }
      clock.set(from);
      controls.current = animate(clock, end, { duration: end - from, ease: "linear", onComplete: finish });
    },
    [clock, count, done, end],
  );

  useEffect(() => {
    if (!started || !count || clock.get() >= end) return;
    const frame = requestAnimationFrame(() => play(clock.get()));
    return () => {
      cancelAnimationFrame(frame);
      controls.current?.stop();
    };
  }, [started, count, end, play, clock]);

  useMotionValueEvent(clock, "change", (v) => {
    const now = clamp(Math.floor((v - TURN[1]) / EACH) + 1, 0, count);
    if (now > opened) setOpened(now);
  });

  if (!count) return null;

  const skip = () => {
    const next = (Math.floor(clock.get() / EACH) + 1) * EACH;
    play(next >= count * EACH ? end : next);
    if (next >= count * EACH) box.current?.focus({ preventScroll: true });
  };
  const pair = layout.wide && count > 1;
  const width = pair ? 610 : SCENE.width;
  return (
    <div
      ref={box}
      tabIndex={-1}
      className={cx("relative w-full overflow-x-clip pb-8 outline-none", className)}
    >
      <div role="status" className="sr-only">
        {shown.slice(0, opened).map((g) => (
          <p key={g.id}>
            {g.team.name} opened their gamble: {pickText(g.pick).toLowerCase()}.
          </p>
        ))}
      </div>
      <div aria-hidden className="relative mx-auto" style={{ width: width * layout.scale, height: stageHeight(layout) * layout.scale }}>
        <div className="absolute top-0 left-0 origin-top-left" style={{ width, transform: `scale(${layout.scale})` }}>
          {shown.map((g, i) => (
            <EnvelopeScene key={g.id} gamble={g} index={i} clock={clock} layout={layout} />
          ))}
        </div>
      </div>
      {started && !finished && (
        <button
          type="button"
          onClick={skip}
          className="absolute inset-0 z-10 flex items-end justify-center text-sm font-semibold text-ink"
        >
          Tap to skip
        </button>
      )}
      {!started && (
        <div className="mt-2 flex justify-center">
          <Button onClick={() => setStarted(true)}>{count > 1 ? "Open the gambles" : "Open the gamble"}</Button>
        </div>
      )}
    </div>
  );
}
