import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPoller, nextDelay, POLL_MS, SAFETY_MS, SPREAD_MS, type VersionedSnapshot } from "@/components/live/poller";
import { safePath } from "@/lib/safe-path";
import type { LiveSnapshot } from "@/lib/types";

const T0 = Date.parse("2027-01-01T04:00:00Z");
const snap = (ms: number) => ({ serverNow: new Date(T0 + ms).toISOString() }) as LiveSnapshot;

describe("live poller", () => {
  beforeEach(() => void vi.useFakeTimers({ now: T0 }));
  afterEach(() => void vi.useRealTimers());
  const make = (fetchSnapshot: () => Promise<LiveSnapshot>) => createPoller(snap(0), { fetchSnapshot, random: () => 0.5 });

  it("polls at once, then every 5 seconds, and stops", async () => {
    const f = vi.fn(async () => snap(Date.now() - T0));
    const p = make(f);
    p.start();
    await vi.advanceTimersByTimeAsync(POLL_MS * 2 + 10);
    expect(f).toHaveBeenCalledTimes(3);
    p.stop();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(f).toHaveBeenCalledTimes(3);
  });

  it("never goes back to an older snapshot", async () => {
    const replies = [snap(9000), snap(4000)];
    const p = make(async () => replies.shift() ?? snap(9000));
    p.start();
    await vi.advanceTimersByTimeAsync(POLL_MS + 10);
    expect(p.getState().snapshot).toEqual(snap(9000));
  });

  it("tells missed updates from ordinary ones", async () => {
    const replies = [snap(6000), snap(12_000), snap(600_000), snap(605_000), snap(1000)];
    const p = make(async () => replies.shift()!);
    const epochs: number[] = [];
    p.subscribe(() => epochs.push(p.getState().epoch));
    p.start();
    await vi.advanceTimersByTimeAsync(POLL_MS * 4 + 10);
    expect(epochs).toEqual([0, 0, 1, 1, 1]);
    p.stop();
  });

  it("warns after two failures with the age of the data, backs off, then recovers", async () => {
    let fail = true;
    const f = vi.fn(async () => {
      if (fail) throw new Error("offline");
      return snap(Date.now() - T0);
    });
    const p = make(f);
    p.start();
    await vi.advanceTimersByTimeAsync(10);
    expect(p.getState().staleSinceMs).toBeNull();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(p.getState().staleSinceMs).toBe(T0);
    fail = false;
    await vi.advanceTimersByTimeAsync(20_000);
    expect(p.getState().staleSinceMs).toBeNull();
    p.stop();
  });

  it("caps the wait at about 30 seconds", () => {
    expect(nextDelay(10, () => 1)).toBe(30_500);
  });
});

describe("live poller with a stream", () => {
  beforeEach(() => void vi.useFakeTimers({ now: T0 }));
  afterEach(() => void vi.useRealTimers());
  const at = (version: number, ms = Date.now() - T0): VersionedSnapshot => ({ ...snap(ms), version });
  /** The server is at `db.version`. Counts what was asked for. */
  const setup = async (db = { version: 7, fail: false }) => {
    const f = vi.fn<(signal: AbortSignal, since?: number) => Promise<VersionedSnapshot>>(async () => {
      if (db.fail) throw new Error("offline");
      return at(db.version);
    });
    const p = createPoller(snap(0), { fetchSnapshot: f, random: () => 0.5 });
    p.start();
    await vi.advanceTimersByTimeAsync(10);
    p.setStreaming(true);
    p.heard(db.version);
    f.mockClear();
    return { db, f, p, asked: () => f.mock.calls.map(([, since]) => since) };
  };

  it("asks once a minute while nothing changes, and soon after a change", async () => {
    const { db, f, p, asked } = await setup();
    await vi.advanceTimersByTimeAsync(SAFETY_MS - 1000);
    expect(f).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2000);
    expect(asked()).toEqual([undefined]);
    db.version = 8;
    p.heard(8);
    await vi.advanceTimersByTimeAsync(SPREAD_MS);
    expect(asked()).toEqual([undefined, 8]);
    p.heard(8);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(f).toHaveBeenCalledTimes(2);
    p.stop();
  });

  it("asks again when a change arrives during a request, without cancelling it", async () => {
    const answers: ((s: VersionedSnapshot) => void)[] = [];
    const asked: (number | undefined)[] = [];
    const p = createPoller(at(1), { random: () => 0.5, fetchSnapshot: (_, since) => new Promise((r) => { asked.push(since); answers.push(r); }) });
    p.start();
    p.setStreaming(true);
    answers[0]!(at(2));
    await vi.advanceTimersByTimeAsync(0);
    p.heard(3);
    await vi.advanceTimersByTimeAsync(SPREAD_MS);
    p.heard(4);
    answers[1]!(at(3));
    await vi.advanceTimersByTimeAsync(SPREAD_MS);
    answers[2]!(at(4));
    await vi.advanceTimersByTimeAsync(SPREAD_MS);
    expect(asked).toEqual([undefined, 3, 4]);
    expect(p.getState().snapshot).toMatchObject({ version: 4 });
    p.stop();
  });

  it("takes a higher version even if it was made earlier, and never a lower one", async () => {
    const replies = [at(5, 9000), at(6, 8900), at(5, 9500)];
    const p = createPoller(at(1, 0), { fetchSnapshot: async () => replies.shift() ?? at(6, 8900), random: () => 0.5 });
    p.start();
    await vi.advanceTimersByTimeAsync(POLL_MS * 2 + 10);
    expect(replies).toEqual([]);
    expect(p.getState().snapshot).toMatchObject({ version: 6 });
    p.stop();
  });

  it("still animates a goal after a quiet minute, but not after silence", async () => {
    const { db, p } = await setup();
    for (let i = 0; i < 4; i++) {
      await vi.advanceTimersByTimeAsync(10_000);
      p.heard(7);
    }
    db.version = 8;
    p.heard(8);
    await vi.advanceTimersByTimeAsync(SPREAD_MS);
    expect(p.getState()).toMatchObject({ epoch: 0, snapshot: { version: 8 } });
    p.stop();
    await vi.advanceTimersByTimeAsync(30_000);
    p.start();
    await vi.advanceTimersByTimeAsync(10);
    expect(p.getState().epoch).toBe(1);
    p.stop();
  });

  it("goes back to every 5 seconds without the stream, with no warning", async () => {
    const { f, p } = await setup();
    p.setStreaming(false);
    await vi.advanceTimersByTimeAsync(SPREAD_MS + POLL_MS * 3);
    expect(f).toHaveBeenCalledTimes(4);
    expect(p.getState().staleSinceMs).toBeNull();
    p.stop();
  });

  it("keeps its back-off while requests fail, then asks without a version", async () => {
    const { db, p, asked } = await setup();
    db.fail = true;
    p.heard(8);
    await vi.advanceTimersByTimeAsync(SPREAD_MS);
    for (let i = 0; i < 4; i++) {
      p.heard(8); // a repeat must not cut the wait short
      await vi.advanceTimersByTimeAsync(2000);
    }
    expect(asked()).toEqual([8]);
    await vi.advanceTimersByTimeAsync(3000);
    expect(asked()).toEqual([8, undefined]);
    expect(p.getState().staleSinceMs).not.toBeNull();
    db.fail = false;
    db.version = 8;
    await vi.advanceTimersByTimeAsync(21_000);
    expect(p.getState()).toMatchObject({ staleSinceMs: null, snapshot: { version: 8 } });
    p.stop();
  });

  it("does nothing after stopping", async () => {
    const { f, p } = await setup();
    p.stop();
    p.heard(9);
    p.setStreaming(false);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(f).not.toHaveBeenCalled();
  });
});

describe("safePath", () => {
  it("keeps paths on this site and refuses everything else", () => {
    expect(safePath("/captain?x=1")).toBe("/captain?x=1");
    for (const bad of ["/.//evil.com", "/a/..//evil.com", "/%2e//evil.com", "//evil.com", "/\\evil.com", "https://evil.com", "javascript:alert(1)", "", null, "/\t/evil.com"]) {
      expect(safePath(bad, "/login")).toBe("/login");
    }
  });
});
