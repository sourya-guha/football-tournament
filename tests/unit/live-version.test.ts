import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSharedRead, createVersionBroadcast } from "@/lib/server/live-version";

const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const setup = () => {
  const state = { version: 3, fail: false };
  const read = vi.fn(async () => {
    if (state.fail) throw new Error("asleep");
    return state.version;
  });
  const broadcast = createVersionBroadcast(read);
  const phone = () => {
    const got: string[] = [];
    const p = { got, closed: false, leave: () => {} };
    p.leave = broadcast.join({ send: (t) => void got.push(t.trim()), close: () => { p.closed = true; } });
    return p;
  };
  return { state, read, broadcast, phone };
};

describe("version broadcast", () => {
  it("reads twice a second for a hundred phones, and not at all for none", async () => {
    const { read, phone, broadcast } = setup();
    await wait(5000);
    expect(read).not.toHaveBeenCalled();
    const phones = Array.from({ length: 100 }, phone);
    await wait(10_050);
    expect(read).toHaveBeenCalledTimes(21);
    phones.forEach((p) => p.leave());
    expect(broadcast.size()).toBe(0);
    await wait(60_000);
    expect(read).toHaveBeenCalledTimes(21);
    phone();
    await wait(1050);
    expect(read).toHaveBeenCalledTimes(24);
  });

  it("greets with the version, then speaks only on a change or every 10 seconds", async () => {
    const { state, phone } = setup();
    const p = phone();
    await wait(9500);
    expect(p.got).toEqual(["data: 3"]);
    state.version = 4;
    await wait(1000);
    expect(p.got).toEqual(["data: 3", "data: 4"]);
    const late = phone();
    expect(late.got).toEqual(["data: 4"]); // no waiting for the next read
    await wait(10_500);
    expect(p.got).toEqual(["data: 3", "data: 4", "data: 4"]);
  });

  it("says goodbye after 4 minutes 45 seconds", async () => {
    const { phone, broadcast } = setup();
    const p = phone();
    await wait(284_000);
    expect(p.closed).toBe(false);
    await wait(2000);
    expect(p.closed).toBe(true);
    expect(p.got.at(-1)).toBe("event: bye\ndata: 1");
    expect(broadcast.size()).toBe(0);
  });

  it("sends phones away without a goodbye when the database can't be read, and recovers", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { state, phone } = setup();
    const p = phone();
    await wait(1500);
    state.fail = true;
    await wait(3000);
    expect(p.closed).toBe(false);
    await wait(3000);
    expect(p.closed).toBe(true);
    expect(p.got.at(-1)).toBe("data: 3");
    expect(console.error).toHaveBeenCalledTimes(1);
    state.fail = false;
    const back = phone();
    await wait(10);
    expect(back.got).toEqual(["data: 3"]);
  });

  it("forgets a phone that can no longer be written to", async () => {
    const { broadcast, read } = setup();
    broadcast.join({ send: () => { throw new TypeError("closed"); }, close: () => { throw new TypeError("closed"); } });
    await wait(5000);
    expect(broadcast.size()).toBe(0);
    expect(read).toHaveBeenCalledTimes(1);
  });
});

it("shares version reads between callers, each starting after they asked", async () => {
  let version = 1;
  const read = vi.fn(async () => { const v = version; await new Promise((r) => setTimeout(r, 50)); return v; });
  const current = createSharedRead(read, 200);
  const first = Array.from({ length: 50 }, current);
  await wait(10); // that read is on its way, so it may miss the next change
  version = 2;
  const second = Array.from({ length: 50 }, current);
  await wait(300);
  expect(new Set(await Promise.all(first))).toEqual(new Set([1]));
  expect(new Set(await Promise.all(second))).toEqual(new Set([2]));
  expect(read).toHaveBeenCalledTimes(2);
});
