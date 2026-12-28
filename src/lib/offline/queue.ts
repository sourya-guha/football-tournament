/**
 * Durable, ordered outbox for the admin console (DESIGN.md section 15).
 *
 * An item is written to IndexedDB before the screen confirms it, then sent in order. A crash or lost
 * response only means it is sent again, so the server must treat a repeated `item.id` as already done,
 * for clock changes as well as events.
 *
 * Versions: clock changes carry the match version they expect, but queued ones cannot know what version
 * the changes ahead of them will produce. `beforeSend` runs just before each attempt so the console can
 * substitute the version returned by its own previous change. Do not substitute one learned from
 * another laptop's change without telling the admin: refusing that is what the version is for.
 */
import { openDB, type DBSchema, type IDBPDatabase } from "idb";

type EventPayload = { eventId: string } & Record<string, unknown>;
type ClockPayload = { expectedVersion: number } & Record<string, unknown>;

export interface PayloadByKind {
  /** `eventId` is also the item id. */
  record_event: EventPayload;
  edit_event: EventPayload;
  void_event: EventPayload;
  restore_event: EventPayload;
  end_first_half: ClockPayload;
  start_second_half: ClockPayload;
  end_second_half: ClockPayload;
  start_golden: ClockPayload;
  end_golden: ClockPayload;
  finish_shootout: ClockPayload;
  set_stoppage: ClockPayload;
}
export type QueueKind = keyof PayloadByKind;

interface ItemBase {
  id: string;
  /** Sending order, assigned by the database. */
  seq: number;
  matchId: number;
  createdAt: string;
  /** Counted before each send, so 0 proves the server has never seen the item. */
  attempts: number;
  state: "waiting" | "refused";
  error: string | null;
}
export type QueueItem = { [K in QueueKind]: ItemBase & { kind: K; payload: PayloadByKind[K] } }[QueueKind];
export type NewQueueItem = {
  [K in QueueKind]: { id?: string; matchId: number; kind: K; payload: PayloadByKind[K] };
}[QueueKind];

export type SendResult = { ok: true } | { ok: false; error: string; retryable: boolean };

export interface QueueSnapshot {
  /** False until the saved items have been read; until then the counts mean nothing. */
  ready: boolean;
  /** Includes items held behind a refused one. */
  waiting: number;
  refused: number;
  online: boolean;
  /** This tab is sending now. */
  sending: boolean;
  /** Everything not yet accepted, in order. */
  items: readonly QueueItem[];
}

export interface QueueOptions {
  /** Throwing counts as a network failure. The signal aborts when the attempt times out. */
  send: (item: QueueItem, signal: AbortSignal) => Promise<SendResult>;
  /** Returns the item to send. The change is not saved, so it runs again on every attempt. */
  beforeSend?: (item: QueueItem) => QueueItem | Promise<QueueItem>;
  dbName?: string;
  sendTimeoutMs?: number;
  /** Defaults to the browser's Web Locks. Null uses a timed lease in IndexedDB instead. */
  locks?: Pick<LockManager, "request"> | null;
}

interface Schema extends DBSchema {
  outbox: { key: number; value: QueueItem; indexes: { id: string } };
  lease: { key: string; value: { owner: string; until: number } };
}

type Outcome = "idle" | "retry" | "busy";

const MIN_BACKOFF_MS = 1_000;
const MAX_BACKOFF_MS = 30_000;

export const INITIAL_SNAPSHOT: QueueSnapshot = {
  ready: false,
  waiting: 0,
  refused: 0,
  online: true,
  sending: false,
  items: [],
};

/** Items with the same key build on each other, so a refused one holds the later ones. */
function dependencyKey(item: QueueItem): string {
  switch (item.kind) {
    case "record_event":
    case "edit_event":
    case "void_event":
    case "restore_event":
      return `event:${item.payload.eventId}`;
    case "set_stoppage":
      return `stoppage:${item.matchId}`;
    default:
      return `clock:${item.matchId}`;
  }
}

/** The refused item that must be retried or discarded before this one can go, if any. */
export function heldBy(item: QueueItem, items: readonly QueueItem[]): QueueItem | null {
  const key = dependencyKey(item);
  return items.find((i) => i.seq < item.seq && i.state === "refused" && dependencyKey(i) === key) ?? null;
}

export class OfflineQueue {
  private readonly options: QueueOptions;
  private readonly dbName: string;
  private readonly sendTimeoutMs: number;
  private readonly owner = Math.random().toString(36).slice(2);
  private readonly listeners = new Set<(snapshot: QueueSnapshot) => void>();
  private db: Promise<IDBPDatabase<Schema>> | null = null;
  private snapshot = INITIAL_SNAPSHOT;
  private channel: BroadcastChannel | null = null;
  private running = false;
  private flushing = false;
  private wakeAfterFlush: "no" | "yes" | "skip_backoff" = "no";
  private failures = 0;
  private reachable = true;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private sweep: ReturnType<typeof setInterval> | null = null;
  private reads = 0;
  private lastRead = 0;

  constructor(options: QueueOptions) {
    this.options = options;
    this.dbName = options.dbName ?? "bbc-console";
    this.sendTimeoutMs = options.sendTimeoutMs ?? 15_000;
  }

  /** Resolves once the item is on disk. If it rejects, the item was not saved: tell the admin. */
  async enqueue(input: NewQueueItem): Promise<QueueItem> {
    const id = input.kind === "record_event" ? input.payload.eventId : (input.id ?? crypto.randomUUID());
    const draft = { ...input, id, createdAt: new Date().toISOString(), attempts: 0, state: "waiting", error: null };
    const db = await this.open();
    const tx = db.transaction("outbox", "readwrite", { durability: "strict" });
    let item = await tx.store.index("id").get(id);
    if (!item) {
      const seq = await tx.store.add(draft as unknown as QueueItem); // the database fills in seq
      item = { ...draft, seq } as QueueItem;
    }
    await tx.done;
    await this.changed();
    this.wake();
    return item;
  }

  /** Sends a refused item again in its original place, or skips the wait for a waiting one. */
  async retry(id: string): Promise<void> {
    await this.update(id, (item) => ({ ...item, state: "waiting", error: null }));
    await this.changed();
    this.wake(true);
  }

  /**
   * Removes an item for good. It does not undo anything on the server; queue a void_event for that.
   * Discarding an event the server never took also discards later edits and undos of it. If the server
   * may have it (sent, but no answer), those are kept so an undo still arrives.
   */
  async discard(id: string): Promise<void> {
    const db = await this.open();
    const tx = db.transaction("outbox", "readwrite", { durability: "strict" });
    const all = await tx.store.getAll();
    const item = all.find((i) => i.id === id);
    if (item) {
      const neverStored = item.kind === "record_event" && (item.state === "refused" || item.attempts === 0);
      const doomed = all.filter(
        (i) => i === item || (neverStored && i.seq > item.seq && dependencyKey(i) === dependencyKey(item)),
      );
      for (const i of doomed) await tx.store.delete(i.seq);
    }
    await tx.done;
    await this.changed();
    this.wake();
  }

  /** Everything not yet accepted by the server, refused items included, in order. */
  async pending(): Promise<QueueItem[]> {
    return (await this.open()).getAll("outbox");
  }

  getSnapshot = (): QueueSnapshot => this.snapshot;

  /** Calls the listener on every change, not immediately. Returns the unsubscribe function. */
  subscribe = (listener: (snapshot: QueueSnapshot) => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Starts sending and listening. Browser only. */
  start(): void {
    if (this.running) return;
    this.running = true;
    if (typeof window !== "undefined") {
      window.addEventListener("online", this.onOnline);
      window.addEventListener("offline", this.publish);
    }
    if (typeof BroadcastChannel !== "undefined") {
      this.channel = new BroadcastChannel(this.dbName);
      this.channel.onmessage = () => void this.refresh();
    }
    // Picks up items left by a tab that closed before sending them.
    this.sweep = setInterval(() => this.wake(), MAX_BACKOFF_MS);
    // Asks the browser not to clear our storage when the disk is full. Refusal is fine.
    if (typeof navigator !== "undefined") navigator.storage?.persist?.().catch(() => {});
    void this.refresh();
    this.wake();
  }

  /** Stops after the item being sent, if any. Items stay saved and enqueue still works. */
  stop(): void {
    if (!this.running) return;
    this.running = false;
    this.clearTimer();
    if (this.sweep) clearInterval(this.sweep);
    this.sweep = null;
    this.channel?.close();
    this.channel = null;
    if (typeof window !== "undefined") {
      window.removeEventListener("online", this.onOnline);
      window.removeEventListener("offline", this.publish);
    }
  }

  // Storage

  private open(): Promise<IDBPDatabase<Schema>> {
    if (this.db) return this.db;
    const forget = () => {
      this.db = null;
    };
    const opening = openDB<Schema>(this.dbName, 1, {
      upgrade(db) {
        db.createObjectStore("outbox", { keyPath: "seq", autoIncrement: true }).createIndex("id", "id", { unique: true });
        db.createObjectStore("lease");
      },
      blocking(_current, _blocked, event) {
        forget();
        (event.target as IDBDatabase).close();
      },
      terminated: forget,
    });
    this.db = opening;
    opening.catch(forget); // so the next call tries again
    return opening;
  }

  /** Returns the saved item, or null if it has been discarded meanwhile. */
  private async update(id: string, change: (item: QueueItem) => QueueItem): Promise<QueueItem | null> {
    const db = await this.open();
    const tx = db.transaction("outbox", "readwrite", { durability: "strict" });
    const item = await tx.store.index("id").get(id);
    const next = item ? change(item) : null;
    if (next) await tx.store.put(next);
    await tx.done;
    return next;
  }

  // Status

  private async changed(): Promise<void> {
    this.channel?.postMessage("changed");
    await this.refresh();
  }

  private async refresh(): Promise<void> {
    const read = ++this.reads;
    try {
      const items = await this.pending();
      if (read < this.lastRead) return; // a newer read has already been shown
      this.lastRead = read;
      this.snapshot = { ...this.snapshot, ready: true, items };
      this.publish();
    } catch {
      // Keep the last known status; the next change reads again.
    }
  }

  private publish = (): void => {
    const { items } = this.snapshot;
    const refused = items.filter((i) => i.state === "refused").length;
    const connected = typeof navigator === "undefined" || navigator.onLine !== false;
    this.snapshot = { ...this.snapshot, refused, waiting: items.length - refused, online: connected && this.reachable };
    for (const listener of this.listeners) listener(this.snapshot);
  };

  private setSending(sending: boolean): void {
    this.snapshot = { ...this.snapshot, sending };
    this.publish();
  }

  // Sending

  private onOnline = (): void => {
    this.reachable = true;
    this.publish();
    this.wake(true);
  };

  private clearTimer(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private wake(skipBackoff = false): void {
    if (!this.running) return;
    if (skipBackoff) {
      this.failures = 0;
      this.clearTimer();
    }
    if (this.flushing) {
      if (skipBackoff) this.wakeAfterFlush = "skip_backoff";
      else if (this.wakeAfterFlush === "no") this.wakeAfterFlush = "yes";
    } else if (!this.timer) {
      void this.flush();
    }
  }

  private wakeIn(ms: number): void {
    this.clearTimer();
    this.timer = setTimeout(() => {
      this.timer = null;
      this.wake();
    }, ms);
  }

  private async flush(): Promise<void> {
    this.flushing = true;
    this.wakeAfterFlush = "no";
    let outcome: Outcome;
    try {
      outcome = await this.withLock((renew) => this.sendAll(renew));
    } catch {
      outcome = "retry"; // storage or lock trouble
    }
    this.flushing = false;
    if (!this.running) return;
    // Read again: it may have changed while sending.
    const wake = this.wakeAfterFlush as "no" | "yes" | "skip_backoff";
    if (wake === "skip_backoff" || (wake === "yes" && outcome === "idle")) void this.flush();
    else if (outcome === "retry") this.wakeIn(Math.min(MIN_BACKOFF_MS * 2 ** this.failures++, MAX_BACKOFF_MS));
    else if (outcome === "busy") this.wakeIn(MIN_BACKOFF_MS);
  }

  /** Only one tab at a time gets past here. */
  private async withLock(work: (renew: () => Promise<boolean>) => Promise<Outcome>): Promise<Outcome> {
    const { locks = typeof navigator === "undefined" ? null : navigator.locks } = this.options;
    if (locks) return await locks.request(`${this.dbName}-send`, () => work(async () => true));
    if (!(await this.takeLease())) return "busy";
    try {
      return await work(() => this.takeLease());
    } finally {
      const tx = (await this.open()).transaction("lease", "readwrite");
      if ((await tx.store.get("send"))?.owner === this.owner) await tx.store.delete("send");
      await tx.done;
    }
  }

  /** Taken again before every item, and outlasts one attempt, so a crashed tab frees it by itself. */
  private async takeLease(): Promise<boolean> {
    const tx = (await this.open()).transaction("lease", "readwrite");
    const lease = await tx.store.get("send");
    const free = !lease || lease.owner === this.owner || lease.until <= Date.now();
    if (free) await tx.store.put({ owner: this.owner, until: Date.now() + this.sendTimeoutMs + 5_000 }, "send");
    await tx.done;
    return free;
  }

  private async sendAll(renew: () => Promise<boolean>): Promise<Outcome> {
    try {
      while (this.running) {
        const items = await this.pending();
        const next = items.find((i) => i.state === "waiting" && !heldBy(i, items));
        if (!next) return "idle";
        if (!(await renew())) return "busy";
        const item = await this.update(next.id, (i) => ({ ...i, attempts: i.attempts + 1 }));
        if (!item) continue;
        if (!this.snapshot.sending) this.setSending(true);

        const result = await this.attempt(item);
        if (result.ok) {
          await (await this.open()).delete("outbox", item.seq);
        } else {
          const state = result.retryable ? "waiting" : "refused";
          await this.update(item.id, (i) => ({ ...i, state, error: result.error }));
        }
        await this.changed();
        if (!result.ok && result.retryable) return "retry";
        this.failures = 0;
      }
      return "idle";
    } finally {
      this.setSending(false);
    }
  }

  private async attempt(item: QueueItem): Promise<SendResult> {
    const controller = new AbortController();
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      const result = await Promise.race([
        (async () => {
          const ready = this.options.beforeSend ? await this.options.beforeSend(item) : item;
          return this.options.send(ready, controller.signal);
        })(),
        new Promise<never>((_, reject) => {
          timeout = setTimeout(() => {
            controller.abort();
            reject(new Error("The server took too long to answer"));
          }, this.sendTimeoutMs);
        }),
      ]);
      this.reachable = true;
      return result;
    } catch (e) {
      this.reachable = false;
      return { ok: false, retryable: true, error: e instanceof Error ? e.message : String(e) };
    } finally {
      clearTimeout(timeout);
    }
  }
}

export const createQueue = (options: QueueOptions) => new OfflineQueue(options);
