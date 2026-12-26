"use client";

import { useEffect, useSyncExternalStore } from "react";
import { INITIAL_SNAPSHOT, type OfflineQueue, type QueueSnapshot } from "./queue";

const serverSnapshot = () => INITIAL_SNAPSHOT;
const count = (n: number) => `${n} ${n === 1 ? "event" : "events"}`;

export function queueStatusText({ ready, online, waiting, refused }: QueueSnapshot): string {
  if (!online) return "Offline, still recording";
  if (!ready) return "Checking saved events";
  if (refused && waiting) return `${count(waiting)} waiting, ${refused} refused`;
  if (refused) return `${count(refused)} refused`;
  return waiting ? `${count(waiting)} waiting` : "Synced";
}

/** Status only, for any component. */
export function useQueueStatus(queue: OfflineQueue): QueueSnapshot & { statusText: string } {
  const snapshot = useSyncExternalStore(queue.subscribe, queue.getSnapshot, serverSnapshot);
  return { ...snapshot, statusText: queueStatusText(snapshot) };
}

/**
 * Runs the queue while mounted and warns before the tab closes with items waiting. Use once, in the
 * console's root, with a queue that keeps its identity between renders.
 */
export function useQueue(queue: OfflineQueue) {
  const status = useQueueStatus(queue);

  useEffect(() => {
    queue.start();
    return () => queue.stop();
  }, [queue]);

  const mustWarn = status.waiting > 0;
  useEffect(() => {
    if (!mustWarn) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true; // older browsers
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [mustWarn]);

  return status;
}
