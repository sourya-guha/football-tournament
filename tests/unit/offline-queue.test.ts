import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createQueue, heldBy, type NewQueueItem, type OfflineQueue, type QueueItem, type QueueOptions, type SendResult } from "@/lib/offline/queue";

const goal = (eventId: string): NewQueueItem => ({ matchId: 1, kind: "record_event", payload: { eventId, type: "goal" } });
const undo = (eventId: string): NewQueueItem => ({ id: `undo-${eventId}`, matchId: 1, kind: "void_event", payload: { eventId } });
const clock = (kind: "end_first_half" | "start_second_half" | "end_second_half"): NewQueueItem => ({
  id: kind,
  matchId: 1,
  kind,
  payload: { expectedVersion: 2 },
});
const refuse: SendResult = { ok: false, error: "No", retryable: false };

/** Waits on real event-loop turns, so the fake clock moves only when a test moves it. */
const turn = () => new Promise<void>((r) => setImmediate(r));
async function until(check: () => boolean) {
  for (let i = 0; i < 2_000; i++) {
    if (check()) return;
    await turn();
  }
  throw new Error("Condition never became true");
}
async function settle() {
  for (let i = 0; i < 60; i++) await turn();
}

/** Keeps each id once, like the real one. */
function fakeServer() {
  const stored: string[] = [];
  const server = {
    stored,
    calls: [] as string[],
    down: false,
    loseNextAnswer: false,
    refusing: new Set<string>(),
    send: async (item: QueueItem): Promise<SendResult> => {
      server.calls.push(item.id);
      if (server.down) throw new Error("Failed to fetch");
      if (server.refusing.has(item.id)) return refuse;
      if (!stored.includes(item.id)) stored.push(item.id);
      if (server.loseNextAnswer) {
        server.loseNextAnswer = false;
        throw new Error("Connection reset");
      }
      return { ok: true };
    },
  };
  return server;
}

function fakeLocks() {
  let last: Promise<unknown> = Promise.resolve();
  const request = (_name: string, work: () => Promise<unknown>) => (last = last.then(work, work));
  return { request } as unknown as NonNullable<QueueOptions["locks"]>;
}

let dbs = 0;
let dbName = "";
let open: OfflineQueue[] = [];
const make = (options: Partial<QueueOptions> & Pick<QueueOptions, "send">) => {
  const queue = createQueue({ dbName, locks: fakeLocks(), ...options });
  open.push(queue);
  return queue;
};
const ids = async (q: OfflineQueue) => (await q.pending()).map((i) => i.id);
const empty = (q: OfflineQueue) => until(() => q.getSnapshot().ready && !q.getSnapshot().items.length && !q.getSnapshot().sending);

beforeEach(() => {
  dbName = `queue-${++dbs}`;
  vi.stubGlobal("window", new EventTarget());
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
});
afterEach(async () => {
  open.forEach((q) => q.stop());
  open = [];
  await settle();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("offline queue", () => {
  it("sends in order, including items added at the same moment", async () => {
    const server = fakeServer();
    const q = make(server);
    const names = Array.from({ length: 8 }, (_, i) => `e${i}`);
    q.start();
    await Promise.all(names.map((n) => q.enqueue(goal(n))));
    await empty(q);
    expect(server.calls).toEqual(names);
  });

  it("saves before confirming, and keeps items and order across a reload", async () => {
    const server = fakeServer();
    const before = make(server);
    await before.enqueue(goal("a"));
    await before.enqueue(goal("b"));
    expect(server.calls).toEqual([]);

    const after = make(server);
    expect(await ids(after)).toEqual(["a", "b"]);
    await after.enqueue(goal("c"));
    after.start();
    await empty(after);
    expect(server.stored).toEqual(["a", "b", "c"]);
  });

  it("queues the same event once", async () => {
    const q = make(fakeServer());
    const [first, second] = [await q.enqueue(goal("a")), await q.enqueue(goal("a"))];
    expect(second.seq).toBe(first.seq);
    expect(await ids(q)).toEqual(["a"]);
  });

  it("rejects when the item cannot be saved", async () => {
    const q = make(fakeServer());
    const payload = { eventId: "a", bad: () => {} };
    await expect(q.enqueue({ matchId: 1, kind: "record_event", payload })).rejects.toThrow();
    expect(await ids(q)).toEqual([]);
  });

  it("resends after a lost answer without a duplicate", async () => {
    const server = fakeServer();
    server.loseNextAnswer = true;
    const q = make(server);
    q.start();
    await q.enqueue(goal("a"));
    await q.enqueue(goal("b"));
    await until(() => server.calls.length === 1 && !q.getSnapshot().sending);
    await vi.advanceTimersByTimeAsync(1_000);
    await empty(q);
    expect(server.calls).toEqual(["a", "a", "b"]);
    expect(server.stored).toEqual(["a", "b"]);
  });

  it("records while offline and sends everything once back online", async () => {
    const server = fakeServer();
    server.down = true;
    const q = make(server);
    q.start();
    await q.enqueue(goal("a"));
    await until(() => !q.getSnapshot().online && !q.getSnapshot().sending);
    await q.enqueue(goal("b"));
    await q.enqueue(undo("a"));
    await settle();
    expect(server.calls).toEqual(["a"]); // new items do not skip the wait
    expect(q.getSnapshot()).toMatchObject({ waiting: 3, refused: 0, online: false });

    server.down = false;
    window.dispatchEvent(new Event("online"));
    await empty(q);
    expect(server.stored).toEqual(["a", "b", "undo-a"]);
    expect(q.getSnapshot().online).toBe(true);
  });

  it("waits 1, 2, 4 up to 30 seconds, and starts over when back online", async () => {
    const server = fakeServer();
    server.down = true;
    const q = make(server);
    q.start();
    await q.enqueue(goal("a"));
    let calls = 1;
    const attempted = async () => {
      await until(() => server.calls.length >= calls && !q.getSnapshot().sending);
      await settle();
      expect(server.calls.length).toBe(calls);
    };
    await attempted();
    for (const seconds of [1, 2, 4, 8, 16, 30, 30]) {
      await vi.advanceTimersByTimeAsync(seconds * 1_000 - 1);
      await attempted();
      await vi.advanceTimersByTimeAsync(1);
      calls++;
      await attempted();
    }
    window.dispatchEvent(new Event("online"));
    calls++;
    await attempted();
    await vi.advanceTimersByTimeAsync(1_000);
    calls++;
    await attempted();
  });

  it("gives up on an answer that never comes, and tries again", async () => {
    const signals: AbortSignal[] = [];
    const q = make({
      sendTimeoutMs: 5_000,
      send: (_item, signal) => {
        signals.push(signal);
        return signals.length === 1 ? new Promise(() => {}) : Promise.resolve({ ok: true });
      },
    });
    q.start();
    await q.enqueue(goal("a"));
    await until(() => signals.length === 1);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(signals[0]!.aborted).toBe(true);
    await until(() => !q.getSnapshot().sending);
    await settle();
    await vi.advanceTimersByTimeAsync(1_000);
    await empty(q);
    expect(signals).toHaveLength(2);
  });

  it("shows a refusal, holds what depends on it and sends the rest", async () => {
    const server = fakeServer();
    server.refusing.add("a");
    const q = make(server);
    for (const item of [goal("a"), undo("a"), goal("b")]) await q.enqueue(item);
    q.start();
    await until(() => server.stored.includes("b") && !q.getSnapshot().sending);
    await settle();
    expect(server.calls).toEqual(["a", "b"]);
    const { items, ...counts } = q.getSnapshot();
    expect(counts).toMatchObject({ waiting: 1, refused: 1, online: true });
    expect(items[0]).toMatchObject({ id: "a", state: "refused", error: "No" });
    expect(heldBy(items[1]!, items)?.id).toBe("a");

    server.refusing.clear();
    await q.retry("a");
    await empty(q);
    expect(server.stored).toEqual(["b", "a", "undo-a"]);
  });

  it("holds later clock changes behind a refused one until it is discarded", async () => {
    const server = fakeServer();
    server.refusing.add("end_first_half");
    const q = make(server);
    await q.enqueue(clock("end_first_half"));
    await q.enqueue(clock("start_second_half"));
    q.start();
    await until(() => q.getSnapshot().refused === 1 && !q.getSnapshot().sending);
    await settle();
    expect(server.calls).toEqual(["end_first_half"]);
    await q.discard("end_first_half");
    await empty(q);
    expect(server.stored).toEqual(["start_second_half"]);
  });

  it("discards an event the server never took along with its undo", async () => {
    const q = make(fakeServer());
    for (const item of [goal("a"), undo("a"), goal("b")]) await q.enqueue(item);
    await q.discard("a");
    expect(await ids(q)).toEqual(["b"]);
  });

  it("keeps the undo when the server may already have the discarded event", async () => {
    const server = fakeServer();
    server.loseNextAnswer = true;
    const q = make(server);
    await q.enqueue(goal("a"));
    await q.enqueue(undo("a"));
    q.start();
    await until(() => server.calls.length === 1 && !q.getSnapshot().sending);
    await q.discard("a");
    expect(await ids(q)).toEqual(["undo-a"]);
  });

  it("does not bring back an item discarded while it was being sent", async () => {
    let answer: (r: SendResult) => void = () => {};
    const send = vi.fn(() => new Promise<SendResult>((r) => (answer = r)));
    const q = make({ send });
    q.start();
    await q.enqueue(goal("a"));
    await until(() => send.mock.calls.length === 1);
    await q.discard("a");
    answer(refuse);
    await empty(q);
    expect(await ids(q)).toEqual([]);
  });

  it("lets the console put the newest version on queued clock changes", async () => {
    let version = 5;
    const sent: unknown[] = [];
    const q = make({
      beforeSend: (item) =>
        item.kind === "end_first_half" || item.kind === "start_second_half"
          ? { ...item, payload: { ...item.payload, expectedVersion: version } }
          : item,
      send: async (item) => {
        sent.push(item.payload.expectedVersion);
        version++;
        return { ok: true };
      },
    });
    await q.enqueue(clock("end_first_half"));
    await q.enqueue(clock("start_second_half"));
    q.start();
    await empty(q);
    expect(sent).toEqual([5, 6]);
  });

  it.each([["Web Locks", fakeLocks], ["the stored lease", () => null]])("sends from one tab at a time using %s", async (_name, lock) => {
    const locks = lock();
    let active = 0;
    let most = 0;
    const calls: string[] = [];
    const send = async (item: QueueItem): Promise<SendResult> => {
      most = Math.max(most, ++active);
      calls.push(item.id);
      await turn();
      active--;
      return { ok: true };
    };
    const [one, two] = [make({ send, locks }), make({ send, locks })];
    for (const n of ["a", "b", "c", "d"]) await one.enqueue(goal(n));
    one.start();
    two.start();
    await two.enqueue(goal("e"));
    for (let i = 0; i < 3; i++) {
      await settle();
      await vi.advanceTimersByTimeAsync(1_000);
    }
    await empty(one);
    await empty(two); // told by the other tab
    expect(calls).toEqual(["a", "b", "c", "d", "e"]);
    expect(most).toBe(1);
  });

  it("takes over the lease of a tab that crashed while sending", async () => {
    const crashed = make({ send: () => new Promise(() => {}), locks: null });
    crashed.start();
    await crashed.enqueue(goal("a"));
    await until(() => crashed.getSnapshot().sending);
    crashed.stop();
    vi.setSystemTime(Date.now() + 21_000);

    const server = fakeServer();
    const q = make({ ...server, locks: null });
    q.start();
    await empty(q);
    expect(server.stored).toEqual(["a"]);
  });

  it("keeps items after stop and carries on after start", async () => {
    const server = fakeServer();
    const q = make(server);
    q.start();
    q.stop();
    await q.enqueue(goal("a"));
    await settle();
    expect(server.calls).toEqual([]);
    q.start();
    await empty(q);
    expect(server.calls).toEqual(["a"]);
  });
});
