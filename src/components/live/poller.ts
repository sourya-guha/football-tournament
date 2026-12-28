import type { ServerTimeSample } from "@/lib/tournament";
import { estimateServerOffset } from "@/lib/tournament";
import type { LiveSnapshot } from "@/lib/types";

/** `version` says how new the public data is. Missing on a page made without it. */
export type VersionedSnapshot = LiveSnapshot & { version?: number };

export const POLL_MS = 5000;
/** While the stream reports changes, ask this often anyway. */
export const SAFETY_MS = 60_000;
/** After a change, phones ask within this time rather than all at once, so the first fills the cache for the rest. */
export const SPREAD_MS = 700;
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
  /** With `since`, the answer must be at least that version. */
  fetchSnapshot: (signal: AbortSignal, since?: number) => Promise<VersionedSnapshot>;
  now?: () => number;
  random?: () => number;
}

export const nextDelay = (failures: number, random = Math.random, every = POLL_MS): number =>
  (failures === 0 ? every : Math.min(POLL_MS * 2 ** failures, MAX_BACKOFF_MS)) + (random() * 2 - 1) * JITTER_MS;

/**
 * Keeps the snapshot fresh while the page is visible: when the stream reports a new version, or by polling
 * when there is no stream. Caches can answer out of order, so older snapshots are ignored.
 */
export function createPoller(initial: VersionedSnapshot, { fetchSnapshot, now = Date.now, random = Math.random }: Deps) {
  let samples: ServerTimeSample[] = [{ serverNow: initial.serverNow, receivedAtMs: now() }];
  let lastOkMs = now();
  let state: LiveState = { snapshot: initial, offsetMs: estimateServerOffset(samples), staleSinceMs: null, epoch: 0 };
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let request: AbortController | null = null;
  let running = false;
  let every = POLL_MS;
  let have = initial.version ?? 0;
  /** The version the stream last reported. 0 without a stream. */
  let want = 0;
  /** Server time at which the data on screen was last known to be current. */
  let currentAt = Date.parse(initial.serverNow);
  const listeners = new Set<() => void>();

  const publish = (next: LiveState) => {
    state = next;
    listeners.forEach((l) => l());
  };
  const schedule = (delay = nextDelay(failures, random, every)) => {
    if (timer) clearTimeout(timer);
    timer = running ? setTimeout(poll, delay) : null;
  };
  const scheduleSoon = () => schedule(random() * SPREAD_MS);

  async function poll() {
    if (timer) clearTimeout(timer);
    timer = null;
    request?.abort();
    const own = new AbortController();
    request = own;
    const timeout = setTimeout(() => own.abort(), TIMEOUT_MS);
    try {
      // After a failure ask without a version, in case the database went back to an older one.
      const snapshot = await fetchSnapshot(own.signal, failures === 0 && want > have ? want : undefined);
      if (request !== own) return;
      failures = 0;
      lastOkMs = now();
      samples = [...samples, { serverNow: snapshot.serverNow, receivedAtMs: lastOkMs }].slice(-SAMPLES);
      const sentAt = Date.parse(snapshot.serverNow);
      const aheadMs = sentAt - Date.parse(state.snapshot.serverNow);
      const version = snapshot.version ?? have;
      // A lower version is an old answer, unless it comes much later: then the database was restored.
      const newer = version === have ? aheadMs >= 0 : version > have || aheadMs > MISSED_MS;
      const missed = newer && sentAt - currentAt > MISSED_MS;
      if (newer) {
        have = version;
        currentAt = Math.max(currentAt, sentAt);
      }
      publish({
        snapshot: newer ? snapshot : state.snapshot,
        offsetMs: estimateServerOffset(samples),
        staleSinceMs: null,
        epoch: state.epoch + (missed ? 1 : 0),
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
        if (failures === 0 && want > have) scheduleSoon();
        else schedule();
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
    /** The stream says the public data is at this version. Hearing the same one again means nothing has changed. */
    heard(version: number) {
      const isNew = version !== want;
      want = version;
      if (version > have) {
        // While requests fail, only a new version is worth cutting the wait short for.
        if (!request && (isNew || failures === 0)) scheduleSoon();
      } else if (version === have) {
        lastOkMs = now();
        currentAt = Math.max(currentAt, lastOkMs + state.offsetMs);
        if (state.staleSinceMs !== null) {
          failures = 0;
          publish({ ...state, staleSinceMs: null });
        }
      }
    },
    /** With a stream, ask once a minute just in case. Without one, every 5 seconds, starting now. */
    setStreaming(on: boolean) {
      every = on ? SAFETY_MS : POLL_MS;
      if (!on) want = 0;
      if (request || failures > 0) return;
      if (on) schedule();
      else scheduleSoon();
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
