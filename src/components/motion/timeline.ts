import { easeInOut } from "motion";

type Ease = (n: number) => number;

export const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n));

/** Eased progress from 0 to 1 as `t` goes from `from` to `to`. Animations here are pure functions of one clock, so they can be skipped to any point. */
export const ramp = (t: number, from: number, to: number, ease: Ease = easeInOut) => ease(clamp((t - from) / (to - from)));

/** A knock that dies away over `length` seconds, between -1 and 1. */
export const shake = (t: number, at: number, length = 0.3) => {
  const since = t - at;
  return since <= 0 || since >= length ? 0 : Math.sin(since * 60) * (1 - since / length) ** 2;
};
