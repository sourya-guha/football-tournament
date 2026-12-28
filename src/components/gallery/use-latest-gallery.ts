"use client";

import { useEffect, useRef, useState } from "react";
import { useVersionChanged } from "../live/use-version-changed";
import type { PublicGallery } from "./types";

/** The stream says when to ask. This is for when it is down; pictures can wait a minute. */
const EVERY_MS = 60_000;
/** The first answer after a change may still come from Vercel's cache, which this outlasts. */
const AGAIN_MS = 3000;

/** What the page was made with, or anything newer. A failed try changes nothing: the next one catches up. */
export function useLatestGallery(initial: PublicGallery): PublicGallery {
  const [fetched, setFetched] = useState(initial);
  const changed = useRef(() => {});
  useVersionChanged(() => changed.current());

  useEffect(() => {
    const abort = new AbortController();
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        // No cookies, so the login session is left alone and the answer can come from the cache.
        const response = await fetch("/gallery/latest", { credentials: "omit", signal: abort.signal });
        if (!response.ok) return;
        const latest = (await response.json()) as PublicGallery;
        setFetched((now) => (latest.madeAt > now.madeAt ? latest : now));
      } catch {
        // Offline, or the page is closing.
      }
    };
    const timer = setInterval(check, EVERY_MS);
    let again: ReturnType<typeof setTimeout> | undefined;
    changed.current = () => {
      void check();
      clearTimeout(again);
      again = setTimeout(check, AGAIN_MS);
    };
    document.addEventListener("visibilitychange", check);
    return () => {
      abort.abort();
      changed.current = () => {};
      clearTimeout(again);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);

  return initial.madeAt > fetched.madeAt ? initial : fetched;
}
