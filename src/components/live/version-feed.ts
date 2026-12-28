/** The reconnect wait is random up to this, so a crowd does not return in the same instant. */
export const RECONNECT_MS = 3000;
/** The first message normally comes within a second. */
export const FIRST_MESSAGE_MS = 8000;
/** The server sends something every 10 seconds. */
export const SILENT_MS = 25_000;
/** A stream that lasted this long was healthy, so losing it is not one failure after another. */
const HEALTHY_MS = 30_000;
const MAX_FAILURES = 2;
/** After giving up: 1 minute, then 2, 4 and at most 5, plus up to half again. */
const RETRY_MS = 60_000;
const MAX_RETRY_MS = 300_000;
const SWITCHED_OFF_MS = 600_000;
/** Going from page to page keeps the same connection. */
const LINGER_MS = 1500;

/** The part of EventSource used here. */
export interface Source {
  addEventListener(type: string, listener: (event: { data?: unknown }) => void): void;
  close(): void;
}
export interface Listener {
  /** Every message, including repeats of the same version, which mean that nothing has changed. */
  onVersion?: (version: number) => void;
  /** False: the stream can't be relied on, so ask for changes yourself. */
  onStreaming?: (on: boolean) => void;
}

/** One connection to /api/live/stream for the whole tab, open while anything listens. */
export function createVersionFeed({ open, random = Math.random }: { open: () => Source; random?: () => number }) {
  const listeners = new Set<Listener>();
  let source: Source | null = null;
  let openedAt = 0;
  let version: number | null = null;
  let streaming = false;
  let failures = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let silence: ReturnType<typeof setTimeout> | undefined;
  let linger: ReturnType<typeof setTimeout> | undefined;

  const setStreaming = (on: boolean) => {
    if (streaming === on) return;
    streaming = on;
    listeners.forEach((l) => l.onStreaming?.(on));
  };
  const disconnect = () => {
    clearTimeout(retry);
    clearTimeout(silence);
    source?.close();
    source = null;
  };
  const connectIn = (ms: number) => {
    disconnect();
    retry = setTimeout(connect, ms);
  };
  const lost = (silent: boolean) => {
    if (Date.now() - openedAt >= HEALTHY_MS) failures = 0;
    failures = Math.max(failures + 1, silent ? MAX_FAILURES : 0);
    if (failures < MAX_FAILURES) return connectIn(random() * RECONNECT_MS);
    connectIn(Math.min(RETRY_MS * 2 ** (failures - MAX_FAILURES), MAX_RETRY_MS) * (1 + random() / 2));
    setStreaming(false);
  };
  const expectWithin = (ms: number) => {
    clearTimeout(silence);
    silence = setTimeout(() => lost(true), ms);
  };

  function connect() {
    disconnect();
    openedAt = Date.now();
    let own: Source;
    try {
      own = open();
    } catch {
      return lost(true); // a browser without EventSource
    }
    source = own;
    const on = (type: string, handle: (data: unknown) => void) =>
      own.addEventListener(type, (event) => { if (source === own) handle(event.data); });
    expectWithin(FIRST_MESSAGE_MS);
    on("message", (data) => {
      const next = Number(data);
      if (!Number.isSafeInteger(next) || next < 1) return;
      expectWithin(SILENT_MS);
      version = next;
      setStreaming(true);
      listeners.forEach((l) => l.onVersion?.(next));
    });
    on("bye", () => {
      failures = 0;
      connectIn(random() * RECONNECT_MS);
    });
    on("off", () => {
      connectIn(SWITCHED_OFF_MS * (1 + random() / 2));
      setStreaming(false);
    });
    // EventSource would reconnect by itself at once and for ever, so it is closed and the waits are ours.
    on("error", () => lost(false));
  }

  const end = () => {
    clearTimeout(linger);
    linger = undefined;
    disconnect();
    streaming = false;
    version = null;
    failures = 0;
  };

  return {
    /** Call the result to stop listening: `now` when the page is hidden or offline, otherwise the next page may take over. */
    listen(listener: Listener): (options?: { now?: boolean }) => void {
      const first = listeners.size === 0 && linger === undefined;
      clearTimeout(linger);
      linger = undefined;
      listeners.add(listener);
      if (first) connect();
      else if (streaming) {
        listener.onStreaming?.(true);
        if (version !== null) listener.onVersion?.(version);
      }
      return ({ now = false } = {}) => {
        if (!listeners.delete(listener) || listeners.size > 0) return;
        if (now) end();
        else linger = setTimeout(end, LINGER_MS);
      };
    },
  };
}

export const versionFeed = createVersionFeed({ open: () => new EventSource("/api/live/stream") });
