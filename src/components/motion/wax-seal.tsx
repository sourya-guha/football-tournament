"use client";

import { easeOut } from "motion";
import { m, useTransform, type MotionValue } from "./m";
import { clamp, ramp } from "./timeline";

/** The seal is drawn in a square this big, centred on SEAL / 2. */
export const SEAL = 92;
const C = SEAL / 2;

const n = (value: number) => value.toFixed(1);
const point = (angle: number, radius: number, cx = C, cy = C): [number, number] => [cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius];
const path = (points: [number, number][]) => `M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}Z`;

/** Wax spreads unevenly under the stamp, so its edge wanders. */
const OUTLINE = path(
  Array.from({ length: 72 }, (_, i) => {
    const a = (i / 72) * Math.PI * 2;
    return point(a, 39 + 1.9 * Math.sin(a * 3 + 0.6) + 1.3 * Math.sin(a * 5 + 2.1) + 0.7 * Math.sin(a * 9));
  }),
);

/** Cracks run from where the seal gives way to its edge, each with a kink. */
const HIT: [number, number] = [C + 3, C - 2];
const RAYS = [-168, -112, -58, -12, 38, 84, 136].map((deg, i) => {
  const a = (deg * Math.PI) / 180;
  const kink = a + [0.24, -0.2, 0.26, -0.28, 0.22, -0.24, 0.2][i]!;
  const back = a + [-0.1, 0.12, -0.09, 0.1, -0.12, 0.08, -0.1][i]!;
  return [point(kink, 12, ...HIT), point(back, 26, ...HIT), point(a, 66, ...HIT)];
});
const line = (points: [number, number][]) => points.map(([x, y]) => `${n(x)} ${n(y)}`).join("L");

type Shard = { d: string; edge: string; angle: number; stuck: boolean; speed: number; spin: number };

const SHARDS: Shard[] = RAYS.map((ray, i) => {
  const next = RAYS[(i + 1) % RAYS.length]!;
  const degrees = [-140, -85, -35, 13, 61, 110, 164][i]!;
  return {
    d: path([HIT, ...ray, ...[...next].reverse()]),
    edge: `M${line([...ray].reverse())}L${line([HIT])}L${line(next)}`,
    angle: (degrees * Math.PI) / 180,
    // The pieces above the flap's tip stay stuck to the flap, as real wax does.
    stuck: i <= 1,
    speed: [0, 0, 250, 285, 190, 205, 265][i]!,
    spin: [0, 0, 300, -380, 240, -290, -340][i]!,
  };
});

const DUST = [-150, -115, -70, -40, -8, 25, 70, 118, 160, -95].map((deg, i) => ({
  angle: (deg * Math.PI) / 180,
  speed: 150 + ((i * 67) % 160),
  size: 2.5 + ((i * 5) % 4),
}));

const CROWN = "M15.5 13.5 13.6 5.6l5.6 3.7L24 2.4l4.8 6.9 5.6-3.7-1.9 7.9z";
const SHIELD = "M13.6 16.6h20.8v10.2c0 7.4-4.7 12.6-10.4 16.2-5.7-3.6-10.4-8.8-10.4-16.2z";
const FEATHERS = "M10.6 15.2C5 16.6 2.2 20.4 2 25c3.3-1 6.6-3.6 8.600-9.800zM10.400 22.600C5.600 23.800 3 27.200 3.200 31.600c3.300-.7 6.200-3.400 7.200-9zM11.200 30.200c-4 .8-6.200 3.600-5.800 7.600 3.200-.3 5.600-2.700 5.800-7.600zM14.200 36.600c-3 .3-5 2.300-5 5.600 2.800.2 5-1.800 5-5.600z";

/** The crest boiled down to what wax can hold: crown, shield, ball and feathers. Drawn in a 48 by 48 box. */
export function Emblem({ colour, x = 0, y = 0 }: { colour: string; x?: number; y?: number }) {
  return (
    <g transform={x || y ? `translate(${x} ${y})` : undefined} fill={colour} stroke="none">
      <path d={CROWN} />
      <path d={FEATHERS} />
      <path d={FEATHERS} transform="matrix(-1 0 0 1 48 0)" />
      <path d={SHIELD} fill="none" stroke={colour} strokeWidth="2" strokeLinejoin="round" />
      <circle cx="24" cy="27" r="6.6" fill="none" stroke={colour} strokeWidth="1.5" />
      <path d="m24 23.700 3.200 2.300-1.200 3.700h-4L20.800 26z" />
      <path d="M24 20.400v3.300M27.200 26l3.100-1M26 29.700l1.900 2.700M22 29.700l-1.900 2.700M20.800 26l-3.100-1" stroke={colour} strokeWidth="1.200" />
    </g>
  );
}

/** Shared shapes for one scene. Every piece of the seal draws from these, so the picture lines up until it breaks. */
export function SealDefs({ id }: { id: string }) {
  return (
    <svg width="0" height="0" className="absolute" aria-hidden>
      <defs>
        <radialGradient id={`${id}-wax`} cx="0.34" cy="0.26" r="0.85">
          <stop offset="0" stopColor="#dc4353" />
          <stop offset="0.42" stopColor="#b51f34" />
          <stop offset="1" stopColor="#7a0f20" />
        </radialGradient>
        <linearGradient id={`${id}-well`} x1="0.15" y1="0.1" x2="0.85" y2="0.95">
          <stop offset="0" stopColor="#8f1528" />
          <stop offset="1" stopColor="#b92339" />
        </linearGradient>
        <linearGradient id={`${id}-rim`} x1="0.15" y1="0.1" x2="0.85" y2="0.95">
          <stop offset="0" stopColor="#4d0713" />
          <stop offset="0.5" stopColor="#8f1528" />
          <stop offset="1" stopColor="#ef7a80" />
        </linearGradient>
        <clipPath id={`${id}-outline`}>
          <path d={OUTLINE} />
        </clipPath>
        <g id={`${id}-blob`}>
          <path d={OUTLINE} fill={`url(#${id}-wax)`} />
          <path d={OUTLINE} fill="none" stroke="#5c0a18" strokeWidth="1.500" />
          <path d="M17 36C20 24 29 15.500 41 13" fill="none" stroke="#f7a9a6" strokeWidth="2.400" strokeLinecap="round" opacity="0.75" />
        </g>
        <g id={`${id}-seal`}>
          <use href={`#${id}-blob`} />
          <circle cx={C} cy={C} r="30" fill={`url(#${id}-well)`} stroke={`url(#${id}-rim)`} strokeWidth="2.200" />
          <circle cx={C} cy={C} r="27" fill="none" stroke="#7a0f20" strokeWidth="0.800" strokeDasharray="1.200 2.200" />
          <g transform={`translate(${C - 23} ${C - 22.5}) scale(0.96)`}>
            <Emblem colour="#5a0815" x={0.9} y={1.1} />
            <Emblem colour="#f28b8c" x={-0.6} y={-0.7} />
            <Emblem colour="#c93147" />
          </g>
        </g>
      </defs>
    </svg>
  );
}

function SealSvg({ children }: { children: React.ReactNode }) {
  return (
    <svg viewBox={`0 0 ${SEAL} ${SEAL}`} width={SEAL} height={SEAL} className="block overflow-visible">
      {children}
    </svg>
  );
}

/** A soft shadow under the seal, so it sits on the paper. */
export function SealShadow({ opacity }: { opacity: MotionValue<number> }) {
  return (
    <m.div className="absolute inset-0" style={{ opacity }}>
      <SealSvg>
        <path d={OUTLINE} transform="translate(1.500 4)" fill="#1e0305" opacity="0.300" />
        <path d={OUTLINE} transform="translate(0.800 2)" fill="#1e0305" opacity="0.350" />
      </SealSvg>
    </m.div>
  );
}

/** The unbroken seal: soft wax first, then with the crest once `stamped`. */
export function WholeSeal({ id, stamped }: { id: string; stamped: boolean }) {
  return (
    <SealSvg>
      <use href={`#${id}-${stamped ? "seal" : "blob"}`} />
    </SealSvg>
  );
}

function ShardPiece({ id, index, t, crack, burst }: { id: string; index: number; t: MotionValue<number>; crack: number; burst: number }) {
  const shard = SHARDS[index]!;
  const dx = Math.cos(shard.angle);
  const dy = Math.sin(shard.angle);
  // Two jolts open the cracks by a hair before everything lets go.
  const gap = (v: number) => 0.7 * ramp(v, crack, crack + 0.05, easeOut) + 1.1 * ramp(v, crack + 0.3, crack + 0.35, easeOut);
  const since = (v: number) => (shard.stuck ? 0 : Math.max(0, v - burst));
  const x = useTransform(t, (v) => dx * (gap(v) + shard.speed * since(v)));
  const y = useTransform(t, (v) => dy * gap(v) + (dy * shard.speed * 0.8 - 90) * since(v) + 820 * since(v) ** 2);
  const rotate = useTransform(t, (v) => shard.spin * since(v));
  const scale = useTransform(t, (v) => 1 + 0.35 * clamp(since(v) * 3));
  const opacity = useTransform(t, (v) => 1 - ramp(since(v), 0.45, 0.72));
  const edge = useTransform(t, (v) => 0.6 * ramp(v, crack, crack + 0.04) + 0.4 * ramp(v, crack + 0.3, crack + 0.34));
  return (
    <m.div
      className="absolute inset-0"
      style={{ x, y, rotate, scale, opacity, originX: (C + dx * 24) / SEAL, originY: (C + dy * 24) / SEAL }}
    >
      <SealSvg>
        <clipPath id={`${id}-shard-${index}`}>
          <path d={shard.d} />
        </clipPath>
        <g clipPath={`url(#${id}-shard-${index})`}>
          <use href={`#${id}-seal`} />
          <g clipPath={`url(#${id}-outline)`}>
            <m.g style={{ opacity: edge }}>
            <path d={shard.edge} fill="none" stroke="#4d0713" strokeWidth="2.600" strokeLinejoin="round" />
            <path d={shard.edge} fill="none" stroke="#e2777c" strokeWidth="0.900" strokeLinejoin="round" />
            </m.g>
          </g>
        </g>
      </SealSvg>
    </m.div>
  );
}

function DustGrain({ grain, t, burst }: { grain: (typeof DUST)[number]; t: MotionValue<number>; burst: number }) {
  const since = (v: number) => Math.max(0, v - burst);
  const x = useTransform(t, (v) => Math.cos(grain.angle) * (18 + grain.speed * since(v)));
  const y = useTransform(t, (v) => Math.sin(grain.angle) * (18 + grain.speed * since(v)) - 60 * since(v) + 700 * since(v) ** 2);
  const opacity = useTransform(t, (v) => (v <= burst ? 0 : 1 - ramp(since(v), 0.3, 0.6)));
  return (
    <m.span
      className="absolute rounded-full bg-[#c93147]"
      style={{ x, y, opacity, width: grain.size, height: grain.size, left: C, top: C }}
    />
  );
}

/** Pieces that fall away, or with `stuck`, the ones that lift with the flap. */
export function BreakingSeal({ stuck, ...rest }: { id: string; t: MotionValue<number>; crack: number; burst: number; stuck: boolean }) {
  return (
    <>
      {SHARDS.map((shard, i) => shard.stuck === stuck && <ShardPiece key={i} index={i} {...rest} />)}
      {!stuck && DUST.map((grain, i) => <DustGrain key={i} grain={grain} t={rest.t} burst={rest.burst} />)}
    </>
  );
}

/** Covers the pieces until the first crack, so no seam gives them away. */
export function UnbrokenSeal({ id, t, crack }: { id: string; t: MotionValue<number>; crack: number }) {
  const opacity = useTransform(t, (v) => (v < crack ? 1 : 0));
  return (
    <m.div className="absolute inset-0" style={{ opacity }}>
      <WholeSeal id={id} stamped />
    </m.div>
  );
}
