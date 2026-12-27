"use client";

import { useEffect, useRef, useState } from "react";

const KEY = "bbc-seen-events";
/** Backs up sessionStorage, which can be blocked or full. Lasts until the page is reloaded. */
const memory = new Set<string>();

function readSeen(): Set<string> {
  const seen = new Set(memory);
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? "[]");
    if (Array.isArray(stored)) for (const id of stored) if (typeof id === "string") seen.add(id);
  } catch {
    // Blocked or damaged: memory still stops repeats on this page.
  }
  return seen;
}

function writeSeen(seen: Set<string>) {
  for (const id of seen) memory.add(id);
  try {
    sessionStorage.setItem(KEY, JSON.stringify([...seen]));
  } catch {
    // As above.
  }
}

/** For tests. */
export function forgetSeenEvents() {
  memory.clear();
}

const NONE: string[] = [];

/**
 * Ids that arrived while this component was mounted, oldest first, for moments that must play once.
 * Whatever is there when `ready` first becomes true counts as old news. The list only grows, and stays
 * the same array until something new arrives, so it can feed a queue. Pass `ready` false until real data has loaded.
 * When `epoch` changes, updates were missed (see LiveState), so what is there then counts as old news too.
 */
export function useOncePerEvent(eventIds: readonly string[], ready: boolean, epoch = 0): string[] {
  const [arrived, setArrived] = useState<string[]>(NONE);
  const startedIn = useRef<number | null>(null);
  const key = JSON.stringify(eventIds);

  useEffect(() => {
    if (!ready) return;
    const ids = JSON.parse(key) as string[];
    const seen = readSeen();
    const fresh = [...new Set(ids)].filter((id) => !seen.has(id));
    if (fresh.length) writeSeen(new Set([...seen, ...fresh]));
    if (startedIn.current !== epoch) {
      startedIn.current = epoch;
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- storage is outside React, so what is new can only be known here
    if (fresh.length) setArrived((before) => [...before, ...fresh]);
  }, [key, ready, epoch]);

  return arrived;
}

/** An opened gamble has no id of its own. */
export const gambleId = (gamble: { matchId: number; teamId: number }) => `gamble-${gamble.matchId}-${gamble.teamId}`;
