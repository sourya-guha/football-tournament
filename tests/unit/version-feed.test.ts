import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createVersionFeed, FIRST_MESSAGE_MS, RECONNECT_MS, SILENT_MS, type Source } from "@/components/live/version-feed";

class FakeSource implements Source {
  handlers = new Map<string, (e: { data?: unknown }) => void>();
  closed = false;
  addEventListener(type: string, handler: (e: { data?: unknown }) => void) { this.handlers.set(type, handler); }
  close() { this.closed = true; }
  emit(type: string, data?: unknown) { this.handlers.get(type)?.({ data }); }
}

let sources: FakeSource[];
const latest = () => sources.at(-1)!;
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);
beforeEach(() => {
  sources = [];
  vi.useFakeTimers();
});
afterEach(() => void vi.useRealTimers());

const setup = (random = 0.5) => {
  const feed = createVersionFeed({ open: () => { const s = new FakeSource(); sources.push(s); return s; }, random: () => random });
  const heard: number[] = [];
  const streaming: boolean[] = [];
  const leave = feed.listen({ onVersion: (v) => heard.push(v), onStreaming: (on) => streaming.push(on) });
  return { feed, heard, streaming, leave };
};

describe("version feed", () => {
  it("passes on versions, repeats included, and ignores nonsense", () => {
    const { heard, streaming } = setup();
    expect(streaming).toEqual([]);
    for (const data of ["4", "4", "5", "abc", "", "-1", "1.5"]) latest().emit("message", data);
    expect(heard).toEqual([4, 4, 5]);
    expect(streaming).toEqual([true]);
  });

  it("comes back within 3 seconds after a goodbye, for as long as it takes, without falling back", async () => {
    const { streaming } = setup(1);
    for (let i = 0; i < 6; i++) {
      latest().emit("message", "4");
      latest().emit("bye", "1");
      expect(latest().closed).toBe(true);
      await wait(RECONNECT_MS - 1);
      expect(sources).toHaveLength(i + 1);
      await wait(1);
      expect(sources).toHaveLength(i + 2);
    }
    expect(streaming).toEqual([true]);
  });

  it("falls back after two failures, tries again later and recovers", async () => {
    const { streaming } = setup();
    latest().emit("message", "4");
    latest().emit("error");
    expect(latest().closed).toBe(true);
    await wait(RECONNECT_MS / 2);
    expect(streaming).toEqual([true]);
    latest().emit("error");
    expect(streaming).toEqual([true, false]);
    await wait(74_000);
    expect(sources).toHaveLength(2);
    await wait(1000); // one minute and a quarter
    expect(sources).toHaveLength(3);
    latest().emit("error"); // the next wait is longer
    await wait(149_000);
    expect(sources).toHaveLength(3);
    await wait(1000);
    latest().emit("message", "9");
    expect(streaming).toEqual([true, false, true]);
  });

  it("does not add up single drops hours apart", async () => {
    const { streaming } = setup();
    for (let i = 0; i < 4; i++) {
      for (let t = 0; t < 4; t++) {
        latest().emit("message", "4");
        await wait(10_000);
      }
      latest().emit("error");
      await wait(RECONNECT_MS);
    }
    expect(streaming).toEqual([true]);
  });

  it("falls back at once on silence, both before and after the first message", async () => {
    const { streaming } = setup();
    await wait(FIRST_MESSAGE_MS);
    expect(latest().closed).toBe(true);
    await wait(75_000);
    latest().emit("message", "4");
    await wait(SILENT_MS - 1);
    latest().emit("message", "4");
    await wait(SILENT_MS - 1);
    expect(streaming).toEqual([true]);
    await wait(1);
    expect(streaming).toEqual([true, false]);
    expect(latest().closed).toBe(true);
  });

  it("waits at least ten minutes when streaming is switched off", async () => {
    const { streaming } = setup(0);
    latest().emit("message", "4");
    latest().emit("off", "1");
    expect(streaming).toEqual([true, false]);
    await wait(599_000);
    expect(sources).toHaveLength(1);
    await wait(1000);
    expect(sources).toHaveLength(2);
  });

  it("shares one connection, hands it from page to page, and closes it when nobody listens", async () => {
    const { feed, leave } = setup();
    latest().emit("message", "4");
    const late = { onVersion: vi.fn(), onStreaming: vi.fn() };
    leave();
    await wait(500);
    const leaveLate = feed.listen(late);
    expect(late.onVersion).toHaveBeenCalledWith(4);
    expect(late.onStreaming).toHaveBeenCalledWith(true);
    await wait(5000);
    expect(sources).toHaveLength(1);
    expect(latest().closed).toBe(false);
    leaveLate({ now: true });
    expect(latest().closed).toBe(true);
    await wait(600_000);
    expect(sources).toHaveLength(1);
  });

  it("works without EventSource", async () => {
    const feed = createVersionFeed({ open: () => { throw new ReferenceError("EventSource is not defined"); } });
    const onStreaming = vi.fn();
    const leave = feed.listen({ onStreaming });
    await wait(1000);
    expect(onStreaming).not.toHaveBeenCalled();
    leave({ now: true });
  });
});
