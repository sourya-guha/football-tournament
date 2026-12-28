"use client";

import { useEffect } from "react";

/** After the first visit, a lost connection shows our own page that keeps trying. See public/sw.js. */
export function OfflinePage() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {}); // private windows refuse; the site works without it
  }, []);
  return null;
}
