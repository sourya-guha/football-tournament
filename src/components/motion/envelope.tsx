"use client";

import type { ReactNode } from "react";
import type { Pick, Team } from "@/lib/types";
import { m, useTransform, type MotionValue } from "./m";
import { clamp } from "./timeline";
import { Emblem, SEAL } from "./wax-seal";

/** Everything in a scene is placed in this box, in px, and scaled as a whole. */
export const SCENE = { width: 280, height: 380 };
export const ENVELOPE = { top: 180, width: 280, height: 186 };
export const CARD = { width: 240, height: 156, left: 20, top: 194 };
const FLAP = 122;
/** The seal covers the tip of the flap, where it holds the envelope shut. */
export const SEAL_AT = { left: 140 - SEAL / 2, top: 108 - SEAL / 2 };

const FLAP_SHAPE = `M1 0H279L152 ${FLAP - 7}Q140 ${FLAP + 3} 128 ${FLAP - 7}Z`;
const PAPER = { side: "#581019", bottom: "#671420", flap: "#751827", edge: "#a3414c", inside: "#3a0a10" };

const layer = "pointer-events-none absolute left-0";

function Defs({ id }: { id: string }) {
  return (
    <defs>
      {/* Laid paper: fine lines you notice only up close. */}
      <pattern id={`${id}-laid`} width="4" height="3" patternUnits="userSpaceOnUse">
        <path d="M0 .5h4" stroke="#f8eedc" strokeWidth="0.500" opacity="0.090" />
      </pattern>
      {/* The lining repeats the feathers of the crest. */}
      <pattern id={`${id}-lining`} width="28" height="20" patternUnits="userSpaceOnUse">
        <path d="M14 20C6 17 2 10 2 1c7 2 12 8 12 19zM14 20c8-3 12-10 12-19-7 2-12 8-12 19z" fill="#8e1526" />
        <path d="M14 20C11 13 7 7 3 2M14 20c3-7 7-13 11-18" stroke="#c1394a" strokeWidth="0.900" fill="none" />
      </pattern>
    </defs>
  );
}

/** The inside of the envelope, behind the card. */
export function EnvelopeBack({ id }: { id: string }) {
  return (
    <svg className={layer} style={{ top: ENVELOPE.top }} width={ENVELOPE.width} height={ENVELOPE.height} viewBox="0 0 280 186">
      <Defs id={`${id}-b`} />
      <rect width="280" height="186" rx="4" fill={PAPER.inside} />
      <rect width="280" height="120" fill={`url(#${id}-b-lining)`} opacity="0.550" />
      <path d="M0 0H280V14H0Z" fill="#1e0305" opacity="0.350" />
    </svg>
  );
}

/** The front folds with the team's name, in front of the card. */
export function EnvelopePocket({ id, name }: { id: string; name: string }) {
  return (
    <div className={layer} style={{ top: ENVELOPE.top, width: ENVELOPE.width, height: ENVELOPE.height }}>
      <svg width="280" height="186" viewBox="0 0 280 186" className="block">
        <Defs id={`${id}-p`} />
        <path d="M0 3Q0 0 3 2L142 100 4 186Q0 186 0 182ZM280 3Q280 0 277 2L138 100 276 186Q280 186 280 182Z" fill={PAPER.side} />
        <path d="M1.500 2 140 99 278.500 2" fill="none" stroke={PAPER.edge} strokeWidth="1.200" opacity="0.700" />
        <path d="M0 184 128 91Q140 83 152 91L280 184" fill="none" stroke="#1e0305" strokeWidth="6" opacity="0.220" />
        <path d="M0 182 128 92Q140 84 152 92L280 182Q280 186 276 186H4Q0 186 0 182Z" fill={PAPER.bottom} />
        <path d="M1 182 128 92.500Q140 84.500 152 92.500L279 182" fill="none" stroke={PAPER.edge} strokeWidth="1.200" />
        <rect width="280" height="186" fill={`url(#${id}-p-laid)`} mask={`url(#${id}-p-cut)`} />
        <mask id={`${id}-p-cut`}>
          <path d="M0 0 140 98 280 0V186H0Z" fill="#fff" />
        </mask>
      </svg>
      <span className="absolute inset-x-3 bottom-2 text-center font-display text-base leading-5 font-semibold text-ivory">{name}</span>
    </div>
  );
}

/** The closed flap, seen from outside, from flat (0) until it stands edge-on (90). Children ride on it. */
export function FlapOutside({ id, angle, children }: { id: string; angle: MotionValue<number>; children?: ReactNode }) {
  const rotateX = useTransform(angle, (a) => Math.min(a, 90));
  const shade = useTransform(angle, (a) => clamp(a / 90) * 0.45);
  const opacity = useTransform(angle, (a) => (a < 90 ? 1 : 0));
  const shadow = useTransform(angle, (a) => clamp(1 - a / 60));
  return (
    <>
      <m.svg className={layer} style={{ top: ENVELOPE.top, opacity: shadow }} width="280" height="140" viewBox="0 0 280 140">
        <path d={FLAP_SHAPE} transform="translate(0 5)" fill="#1e0305" opacity="0.200" />
        <path d={FLAP_SHAPE} transform="translate(0 2.500)" fill="#1e0305" opacity="0.300" />
      </m.svg>
      <m.div
        className={layer}
        style={{ top: ENVELOPE.top, width: 280, height: FLAP, rotateX, opacity, originX: 0.5, originY: 0, transformPerspective: 700 }}
      >
        <svg width="280" height={FLAP} viewBox={`0 0 280 ${FLAP}`} className="block overflow-visible">
          <Defs id={`${id}-f`} />
          <path d={FLAP_SHAPE} fill={PAPER.flap} />
          <path d={FLAP_SHAPE} fill={`url(#${id}-f-laid)`} />
          <path d={`M1.500 .6 128 ${FLAP - 7.5}Q140 ${FLAP + 2} 152 ${FLAP - 7.5}L278.500 .6`} fill="none" stroke="#bd5a62" strokeWidth="1.200" />
          <m.path d={FLAP_SHAPE} fill="#1e0305" style={{ opacity: shade }} />
        </svg>
        {children}
      </m.div>
    </>
  );
}

/** The same flap from the inside, from edge-on (90) until it stands open above the envelope (180). */
export function FlapInside({ id, angle }: { id: string; angle: MotionValue<number> }) {
  const rotateX = useTransform(angle, (a) => Math.max(a, 90));
  const shade = useTransform(angle, (a) => 0.7 - 0.55 * clamp((a - 90) / 90));
  const opacity = useTransform(angle, (a) => (a > 90 ? 1 : 0));
  return (
    <m.div
      className={layer}
      style={{ top: ENVELOPE.top + 1, width: 280, height: FLAP, rotateX, opacity, originX: 0.5, originY: 0, transformPerspective: 700 }}
    >
      <svg width="280" height={FLAP} viewBox={`0 0 280 ${FLAP}`} className="block overflow-visible">
        <Defs id={`${id}-i`} />
        <path d={FLAP_SHAPE} fill={PAPER.flap} />
        <path d={`M18 0H262L149 ${FLAP - 17}Q140 ${FLAP - 9} 131 ${FLAP - 17}Z`} fill={PAPER.inside} />
        <path d={`M18 0H262L149 ${FLAP - 17}Q140 ${FLAP - 9} 131 ${FLAP - 17}Z`} fill={`url(#${id}-i-lining)`} />
        <m.path d={FLAP_SHAPE} fill="#1e0305" style={{ opacity: shade }} />
      </svg>
    </m.div>
  );
}

const PICKS: Record<Pick, string> = { win: "We win", loss: "We lose" };
export const pickText = (pick: Pick) => PICKS[pick];

/** The card's written side. */
export function CardFront({ team, pick }: { team: Team; pick: Pick }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center rounded-control bg-ivory px-4 text-center text-ground">
      <svg className="absolute inset-0" width="240" height="156" viewBox="0 0 240 156">
        <path d="M14 7H226Q226 14 233 14V142Q226 142 226 149H14Q14 142 7 142V14Q14 14 14 7Z" fill="none" stroke="#8e1526" strokeWidth="1.200" />
      </svg>
      <span className="relative font-display text-lg leading-6 font-semibold">{team.name}</span>
      <span className="relative mt-1 font-display text-3xl leading-none font-bold text-ribbon">{pickText(pick)}</span>
    </div>
  );
}

/** The plain side, which shows first so the pick stays hidden until the card turns. */
export function CardBack() {
  return (
    <div className="absolute inset-0 rounded-control bg-[#ead9c0]">
      <svg width="240" height="156" viewBox="0 0 240 156" className="block">
        <rect x="7" y="7" width="226" height="142" rx="2" fill="#8e1526" />
        <rect x="11" y="11" width="218" height="134" rx="1" fill="none" stroke="#ead9c0" strokeWidth="1" />
        <g transform="translate(76 34) scale(1.830)">
          <Emblem colour="#ead9c0" />
        </g>
      </svg>
    </div>
  );
}

/** Two sides of one card: 0 shows the plain side, 180 the pick. */
export function TurningCard({ angle, front, back }: { angle: MotionValue<number>; front: ReactNode; back: ReactNode }) {
  // Light slides off the card as it turns away and returns as it faces you.
  const shade = useTransform(angle, (a) => 0.55 * Math.abs(Math.sin((a * Math.PI) / 180)));
  return (
    <m.div className="absolute inset-0" style={{ rotateY: angle, transformPerspective: 900, transformStyle: "preserve-3d" }}>
      <div className="absolute inset-0 backface-hidden">
        {back}
        <m.div className="absolute inset-0 rounded-control bg-ground" style={{ opacity: shade }} />
      </div>
      <div className="absolute inset-0 rotate-y-180 backface-hidden">
        {front}
        <m.div className="absolute inset-0 rounded-control bg-ground" style={{ opacity: shade }} />
      </div>
    </m.div>
  );
}
