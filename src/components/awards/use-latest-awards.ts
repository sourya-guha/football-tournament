"use client";

import { useEffect, useState } from "react";
import type { PublicAwards } from "./types";

/** Awards come a few times a day, so an open page asks far less often than the score does. */
const EVERY_MS = 20_000;

/** What the page was made with, or anything newer. A failed try changes nothing: the next one catches up. */
export function useLatestAwards(initial: PublicAwards): PublicAwards {
  const [fetched, setFetched] = useState(initial);

  useEffect(() => {
    const abort = new AbortController();
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        // No cookies, so the login session is left alone and the answer can come from the cache.
        const response = await fetch("/awards/latest", { credentials: "omit", signal: abort.signal });
        if (!response.ok) return;
        const latest = (await response.json()) as PublicAwards;
        setFetched((now) => (latest.madeAt > now.madeAt ? latest : now));
      } catch {
        // Offline, or the page is closing.
      }
    };
    const timer = setInterval(check, EVERY_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      abort.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);

  return initial.madeAt > fetched.madeAt ? initial : fetched;
}
