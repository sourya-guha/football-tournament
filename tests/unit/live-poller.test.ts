import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPoller, nextDelay, POLL_MS } from "@/components/live/poller";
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

describe("safePath", () => {
  it("keeps paths on this site and refuses everything else", () => {
    expect(safePath("/captain?x=1")).toBe("/captain?x=1");
    for (const bad of ["/.//evil.com", "/a/..//evil.com", "/%2e//evil.com", "//evil.com", "/\\evil.com", "https://evil.com", "javascript:alert(1)", "", null, "/\t/evil.com"]) {
      expect(safePath(bad, "/login")).toBe("/login");
    }
  });
});
