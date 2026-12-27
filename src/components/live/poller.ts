import type { ServerTimeSample } from "@/lib/tournament";
import { estimateServerOffset } from "@/lib/tournament";
import type { LiveSnapshot } from "@/lib/types";

export const POLL_MS = 5000;
const JITTER_MS = 500;
const MAX_BACKOFF_MS = 30_000;
const TIMEOUT_MS = 8000;
const SAMPLES = 12;
/** Data this much newer than the last means updates were missed: the tab was hidden, or the connection was down. */
export const MISSED_MS = 20_000;

export interface LiveState {
  snapshot: LiveSnapshot;
  /** Add to Date.now() to get server time. */
  offsetMs: number;
  /** Set while the server can't be reached: when the data on screen was last confirmed (device time). */
  staleSinceMs: number | null;
  /** Goes up each time updates were missed. Whatever the next data brings is then old news, and must not be animated. */
  epoch: number;
}

interface Deps {
  fetchSnapshot: (signal: AbortSignal) => Promise<LiveSnapshot>;
  now?: () => number;
  random?: () => number;
}

export const nextDelay = (failures: number, random = Math.random): number =>
  Math.min(POLL_MS * 2 ** failures, MAX_BACKOFF_MS) + (random() * 2 - 1) * JITTER_MS;

/** Polls while the page is visible. Caches can answer out of order, so older snapshots are ignored. */
export function createPoller(initial: LiveSnapshot, { fetchSnapshot, now = Date.now, random = Math.random }: Deps) {
  let samples: ServerTimeSample[] = [{ serverNow: initial.serverNow, receivedAtMs: now() }];
  let lastOkMs = now();
  let state: LiveState = { snapshot: initial, offsetMs: estimateServerOffset(samples), staleSinceMs: null, epoch: 0 };
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let request: AbortController | null = null;
  let running = false;
  const listeners = new Set<() => void>();

  const publish = (next: LiveState) => {
    state = next;
    listeners.forEach((l) => l());
  };
  const schedule = () => {
    if (running) timer = setTimeout(poll, nextDelay(failures, random));
  };

  async function poll() {
    if (timer) clearTimeout(timer);
    timer = null;
    request?.abort();
    const own = new AbortController();
    request = own;
    const timeout = setTimeout(() => own.abort(), TIMEOUT_MS);
    try {
      const snapshot = await fetchSnapshot(own.signal);
      if (request !== own) return;
      failures = 0;
      lastOkMs = now();
      samples = [...samples, { serverNow: snapshot.serverNow, receivedAtMs: lastOkMs }].slice(-SAMPLES);
      const aheadMs = Date.parse(snapshot.serverNow) - Date.parse(state.snapshot.serverNow);
      publish({
        snapshot: aheadMs >= 0 ? snapshot : state.snapshot,
        offsetMs: estimateServerOffset(samples),
        staleSinceMs: null,
        epoch: state.epoch + (aheadMs > MISSED_MS ? 1 : 0),
      });
    } catch {
      if (request !== own) return;
      failures++;
      // One dropped request is normal on mobile data, so it is not worth a warning.
      if (failures >= 2) publish({ ...state, staleSinceMs: lastOkMs });
    } finally {
      clearTimeout(timeout);
      if (request === own) {
        request = null;
        schedule();
      }
    }
  }

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    /** Also call this when the page becomes visible again: it refreshes at once. */
    start() {
      running = true;
      void poll();
    },
    stop() {
      running = false;
      if (timer) clearTimeout(timer);
      timer = null;
      request?.abort();
      request = null;
    },
  };
}
