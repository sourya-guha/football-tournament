"use client";

import { useEffect, useRef } from "react";
import { SPREAD_MS } from "./poller";
import { versionFeed, type Listener } from "./version-feed";

/** Listens while the page is visible and online. Returns the clean-up. */
export function listenWhileVisible(listener: Listener): () => void {
  let leave: ReturnType<typeof versionFeed.listen> | null = null;
  const stop = () => {
    leave?.({ now: true });
    leave = null;
    listener.onStreaming?.(false);
  };
  const sync = () => {
    if (document.visibilityState === "visible") leave ??= versionFeed.listen(listener);
    else stop();
  };
  sync();
  document.addEventListener("visibilitychange", sync);
  window.addEventListener("online", sync);
  window.addEventListener("offline", stop);
  return () => {
    document.removeEventListener("visibilitychange", sync);
    window.removeEventListener("online", sync);
    window.removeEventListener("offline", stop);
    leave?.();
  };
}

/**
 * Calls back soon after anything public changes: scores, squads, awards. Also once after connecting, because
 * something may have changed since the page was made. Needs no provider and shares the tab's one connection.
 * Says nothing while the stream is down, so keep a slow timer of your own as well.
 */
export function useVersionChanged(onChange: (version: number) => void) {
  const callback = useRef(onChange);
  useEffect(() => { callback.current = onChange; });

  useEffect(() => {
    let last: number | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = listenWhileVisible({
      onVersion(version) {
        if (version === last) return;
        last = version;
        clearTimeout(timer);
        timer = setTimeout(() => callback.current(version), Math.random() * SPREAD_MS); // not everyone at once
      },
    });
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, []);
}
