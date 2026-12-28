"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useVersionChanged } from "./use-version-changed";

/** A busy minute has many events, and each refresh draws the page on the server. */
const LEAST_GAP_MS = 4000;

/** Put it on a page drawn by the server, and the page redraws itself when anything public changes. */
export function RefreshOnChange() {
  const router = useRouter();
  const last = useRef(-Infinity);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** The first version heard says only where things stand, but the page may be a moment older than that. */
  useVersionChanged(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      last.current = Date.now();
      router.refresh();
    }, Math.max(0, last.current + LEAST_GAP_MS - Date.now()));
  });
  useEffect(() => () => clearTimeout(timer.current), []);
  return null;
}
