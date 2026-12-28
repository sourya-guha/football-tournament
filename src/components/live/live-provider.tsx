"use client";

import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import type { LiveSnapshot } from "@/lib/types";
import { createPoller, type LiveState, type VersionedSnapshot } from "./poller";
import { listenWhileVisible } from "./use-version-changed";

const LiveContext = createContext<LiveState | null>(null);

async function fetchSnapshot(signal: AbortSignal, since?: number): Promise<VersionedSnapshot> {
  const res = await fetch(since ? `/api/live?v=${since}` : "/api/live", { signal });
  if (!res.ok) throw new Error(`Live data: ${res.status}`);
  return res.json();
}

/** Starts from the server-rendered snapshot, then keeps it fresh while the page is visible, by stream or by polling. */
export function LiveProvider({ initial, children }: { initial: LiveSnapshot; children: ReactNode }) {
  const [poller] = useState(() => createPoller(initial, { fetchSnapshot }));
  const state = useSyncExternalStore(poller.subscribe, poller.getState, poller.getState);

  useEffect(() => {
    const sync = () => (document.visibilityState === "visible" ? poller.start() : poller.stop());
    sync();
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("online", sync);
    const stopListening = listenWhileVisible({ onVersion: poller.heard, onStreaming: poller.setStreaming });
    return () => {
      stopListening();
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("online", sync);
      poller.stop();
    };
  }, [poller]);

  return <LiveContext.Provider value={state}>{children}</LiveContext.Provider>;
}

export function useLive(): LiveState {
  const state = useContext(LiveContext);
  if (!state) throw new Error("useLive needs LiveProvider");
  return state;
}
