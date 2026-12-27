"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

const KEY = "bbc-visitor";
const STILL_HERE_MS = 60_000;
/** Long enough to skip pages that were only passed through. */
const SETTLE_MS = 1000;

let visitor: string | undefined;
function visitorId(): string {
  if (visitor) return visitor;
  try {
    visitor = localStorage.getItem(KEY) ?? undefined;
    if (!visitor) localStorage.setItem(KEY, (visitor = crypto.randomUUID()));
  } catch {
    // Storage is blocked, so this visit counts as a new person.
    visitor ??= crypto.randomUUID();
  }
  return visitor;
}

function report(path: string | null) {
  if (typeof crypto.randomUUID !== "function") return;
  const body = JSON.stringify({ visitor: visitorId(), phone: matchMedia("(pointer: coarse)").matches, path });
  // Counting is a nicety: a lost one is never worth a retry or a message.
  void fetch("/api/visit", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(() => {});
}

/** Counts public page views, and who is still watching, without names. */
export function VisitCounter() {
  const path = usePathname();
  useEffect(() => {
    const timer = setTimeout(() => report(path), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [path]);
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") report(null);
    }, STILL_HERE_MS);
    return () => clearInterval(timer);
  }, []);
  return null;
}
