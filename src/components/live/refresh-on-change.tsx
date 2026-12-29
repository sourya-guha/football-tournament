"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useVersionChanged } from "./use-version-changed";

/** A busy minute has many events, and each refresh draws the page on the server. */
const LEAST_GAP_MS = 4000;

/**
 * Put it on a page drawn by the server, and the page redraws itself when anything public changes.
 * `version` is what the page was drawn from (`pageVersion`): hearing that same one means it is already up to date.
 */
export function RefreshOnChange({ version }: { version: number | null }) {
  const router = useRouter();
  const last = useRef(-Infinity);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useVersionChanged((heard) => {
    clearTimeout(timer.current);
    if (heard === version) return;
    timer.current = setTimeout(() => {
      last.current = Date.now();
      router.refresh();
    }, Math.max(0, last.current + LEAST_GAP_MS - Date.now()));
  });
  useEffect(() => () => clearTimeout(timer.current), []);
  return null;
}
