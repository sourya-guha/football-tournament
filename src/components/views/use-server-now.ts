"use client";

import { useEffect, useRef, useState } from "react";

export interface ServerTime {
  /** `serverNow` of the newest data. */
  serverNow: string;
  /** From estimateServerOffset. Left out, it is worked out from `serverNow` as it arrives. */
  offsetMs?: number;
}

/**
 * Server time in ms, ticking on this device. The first render uses `serverNow` itself, so the server and
 * the browser agree. Ticks land on whole steps counted from `alignMs`, so a clock never skips a second.
 */
export function useServerNow({ serverNow, offsetMs }: ServerTime, everyMs = 1000, alignMs = 0): number {
  const [now, setNow] = useState(() => Date.parse(serverNow));
  const best = useRef(-Infinity);

  useEffect(() => {
    // Delay only ever makes a response look too old, so the largest offset seen is the closest.
    best.current = Math.max(best.current, Date.parse(serverNow) - Date.now());
    const offset = offsetMs ?? best.current;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const t = Date.now() + offset;
      setNow(t);
      const into = (((t - alignMs) % everyMs) + everyMs) % everyMs;
      timer = setTimeout(tick, everyMs - into + 5);
    };
    timer = setTimeout(tick, 0);
    return () => clearTimeout(timer);
  }, [serverNow, offsetMs, everyMs, alignMs]);

  return now;
}
