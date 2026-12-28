"use client";

import { circOut, easeIn, easeInOut, easeOut } from "motion";
import { useEffect, useId, useState } from "react";
import type { Pick, Team } from "@/lib/types";
import { cx } from "../ui/cx";
import {
  CARD, CardBack, CardFront, ENVELOPE, EnvelopeBack, EnvelopePocket, FlapInside, FlapOutside, SCENE, SEAL_AT, TurningCard,
} from "./envelope";
import { animate, m, useMotionValue, useMotionValueEvent, useTransform } from "./m";
import { prefersReducedMotion } from "./reduced-motion";
import { ramp, shake } from "./timeline";
import { useLatest } from "./use-latest";
import { SEAL, SealDefs, SealShadow, WholeSeal } from "./wax-seal";

const LENGTH = 1.2;
const HIT = 0.88;

/** The stamp from behind: a steel head with its turned handle towards you. */
function Stamp() {
  return (
    <svg viewBox="0 0 92 92" width={SEAL} height={SEAL} className="block overflow-visible">
      <circle cx="46" cy="46" r="33" fill="#8fa6d3" />
      <circle cx="46" cy="46" r="32" fill="none" stroke="#eef5ff" strokeWidth="1.500" />
      <circle cx="46" cy="46" r="27" fill="none" stroke="#4a5d85" strokeWidth="1.500" />
      <circle cx="46" cy="45" r="19" fill="#06163a" />
      <circle cx="46" cy="43" r="18" fill="#0d2659" />
      <circle cx="46" cy="41" r="13" fill="#17377a" />
      <path d="M37 36a11 11 0 0 1 10-7" fill="none" stroke="#4cc3ff" strokeWidth="2.500" strokeLinecap="round" />
    </svg>
  );
}

/**
 * The captain's envelope closing: the card drops in, the flap folds down and the seal is stamped, in 1.2 s.
 * It stays sealed at the end. Mount it when the gamble has been saved, and put "Sealed. You can change it until the first match kicks off." beside it.
 */
export function SealGamble({ team, pick, onDone, className }: { team: Team; pick: Pick; onDone?: () => void; className?: string }) {
  const id = useId();
  const t = useMotionValue(0);
  const done = useLatest(onDone);
  const [stamped, setStamped] = useState(false);

  useEffect(() => {
    let controls: ReturnType<typeof animate> | undefined;
    const frame = requestAnimationFrame(() => {
      if (prefersReducedMotion()) {
        t.jump(LENGTH);
        setStamped(true);
        done.current?.();
      } else controls = animate(t, LENGTH, { duration: LENGTH, ease: "linear", onComplete: () => done.current?.() });
    });
    return () => {
      cancelAnimationFrame(frame);
      controls?.stop();
    };
  }, [t, done]);

  useMotionValueEvent(t, "change", (v) => {
    if (v >= HIT && !stamped) setStamped(true);
  });

  const cardY = useTransform(t, (v) => -112 * (1 - ramp(v, 0.04, 0.4, easeIn)));
  const faceUp = useMotionValue(180);
  const flap = useTransform(t, (v) => 180 * (1 - ramp(v, 0.3, 0.64, easeInOut)));
  const wax = useTransform(t, (v) => 0.15 + 0.85 * ramp(v, 0.58, 0.78, circOut) + 0.05 * shake(v, HIT, 0.2));
  const waxOpacity = useTransform(t, (v) => ramp(v, 0.56, 0.62));
  const stamp = {
    scale: useTransform(t, (v) => 1 + 0.9 * (1 - ramp(v, 0.66, HIT, easeIn)) + 0.8 * ramp(v, 0.96, LENGTH, easeOut)),
    y: useTransform(t, (v) => -46 * (1 - ramp(v, 0.66, HIT, easeIn)) - 40 * ramp(v, 0.96, LENGTH, easeOut)),
    opacity: useTransform(t, (v) => ramp(v, 0.66, 0.76) - ramp(v, 1.02, LENGTH)),
  };
  const press = useTransform(t, (v) => 1 - 0.035 * (ramp(v, HIT - 0.03, HIT, easeIn) - ramp(v, 0.94, LENGTH, easeOut)));

  const height = 330;
  return (
    <div className={cx("relative w-full overflow-x-clip", className)}>
      <div aria-hidden className="relative mx-auto" style={{ width: SCENE.width, height }}>
        <m.div className="absolute inset-x-0" style={{ top: height - SCENE.height, height: SCENE.height, scale: press, originY: 0.72 }}>
          <SealDefs id={id} />
          <FlapInside id={id} angle={flap} />
          <EnvelopeBack id={id} />
          <m.div className="absolute" style={{ y: cardY, left: CARD.left, top: CARD.top, width: CARD.width, height: CARD.height }}>
            <TurningCard angle={faceUp} back={<CardBack />} front={<CardFront team={team} pick={pick} />} />
          </m.div>
          <EnvelopePocket id={id} name={team.name} />
          <FlapOutside id={id} angle={flap} />
          <div className="absolute size-[92px]" style={{ left: SEAL_AT.left, top: SEAL_AT.top + ENVELOPE.top }}>
            <m.div className="absolute inset-0" style={{ scale: wax, opacity: waxOpacity }}>
              <SealShadow opacity={waxOpacity} />
              <div className="absolute inset-0">
                <WholeSeal id={id} stamped={stamped} />
              </div>
            </m.div>
            <m.div className="absolute inset-0" style={stamp}>
              <Stamp />
            </m.div>
          </div>
        </m.div>
      </div>
      <p role="status" className="sr-only">
        {stamped ? `${team.name}'s gamble is sealed.` : ""}
      </p>
    </div>
  );
}
