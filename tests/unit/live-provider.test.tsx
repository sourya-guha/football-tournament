// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tournamentAt } from "@/app/preview/views/sample";
import { LiveProvider, useLive } from "@/components/live/live-provider";
import { RefreshOnChange } from "@/components/live/refresh-on-change";
import { useVersionChanged } from "@/components/live/use-version-changed";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

class FakeEventSource {
  static all: FakeEventSource[] = [];
  handlers = new Map<string, (e: { data?: unknown }) => void>();
  closed = false;
  constructor(readonly url: string) { FakeEventSource.all.push(this); }
  addEventListener(type: string, handler: (e: { data?: unknown }) => void) { this.handlers.set(type, handler); }
  close() { this.closed = true; }
  say(type: string, data = "1") { this.handlers.get(type)?.({ data }); }
}
const stream = () => FakeEventSource.all.at(-1)!;
const open = () => FakeEventSource.all.filter((s) => !s.closed).length;

const { snapshot } = tournamentAt("09:40");
let version: number;
const fetchMock = vi.fn<(url: string) => Promise<Response>>(async () => Response.json({ ...snapshot, serverNow: new Date().toISOString(), version }));
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const show = (state: "visible" | "hidden") => act(async () => {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue(state);
  document.dispatchEvent(new Event("visibilitychange"));
});
const urls = () => fetchMock.mock.calls.map(([url]) => url);

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse(snapshot.serverNow) });
  version = 7;
  FakeEventSource.all = [];
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("EventSource", FakeEventSource);
});
afterEach(async () => {
  cleanup();
  await vi.advanceTimersByTimeAsync(5000); // lets the shared connection close
  expect(open()).toBe(0);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const State = () => <p>{useLive().staleSinceMs === null ? "fresh" : "stale"}</p>;
const page = () => render(<LiveProvider initial={snapshot}><State /></LiveProvider>);

describe("LiveProvider", () => {
  it("fetches the new version when the stream reports it", async () => {
    page();
    await wait(10);
    expect(stream().url).toBe("/api/live/stream");
    await act(async () => stream().say("message", "7"));
    version = 8;
    await act(async () => stream().say("message", "8"));
    await wait(700);
    expect(urls()).toEqual(["/api/live", "/api/live?v=8"]);
  });

  it("disconnects while hidden, asks for nothing, and refreshes at once on return", async () => {
    page();
    await wait(10);
    await act(async () => stream().say("message", "7"));
    await show("hidden");
    expect(open()).toBe(0);
    await wait(300_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(FakeEventSource.all).toHaveLength(1);
    await show("visible");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(open()).toBe(1);
    // The new connection has said nothing yet, so it is not trusted.
    await wait(5600);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("polls every 5 seconds with no warning while the stream is blocked", async () => {
    page();
    for (let s = 0; s < 40; s++) {
      if (!stream().closed) await act(async () => stream().say("error"));
      await wait(1000);
    }
    expect(fetchMock.mock.calls.length).toBeGreaterThanOrEqual(7);
    expect(FakeEventSource.all.length).toBeLessThanOrEqual(3);
    expect(screen.getByText("fresh")).toBeTruthy();
  });

  it("polls when the device goes offline, so the page can say how old it is", async () => {
    page();
    await wait(10);
    await act(async () => stream().say("message", "7"));
    fetchMock.mockImplementation(async () => { throw new TypeError("offline"); });
    await act(async () => void window.dispatchEvent(new Event("offline")));
    expect(open()).toBe(0);
    await wait(12_000);
    expect(screen.getByText("stale")).toBeTruthy();
    fetchMock.mockImplementation(async () => Response.json({ ...snapshot, serverNow: new Date().toISOString(), version }));
    await act(async () => void window.dispatchEvent(new Event("online")));
    await wait(10);
    expect(screen.getByText("fresh")).toBeTruthy();
    expect(open()).toBe(1);
  });
});

it("useVersionChanged calls once after connecting and once for each change, over the same connection", async () => {
  const onChange = vi.fn();
  const Other = () => { useVersionChanged(onChange); return null; };
  render(<><LiveProvider initial={snapshot}><State /></LiveProvider><Other /></>);
  await wait(10);
  expect(open()).toBe(1);
  for (const v of ["7", "7", "8", "8"]) {
    await act(async () => stream().say("message", v));
    await wait(1000);
  }
  expect(onChange).toHaveBeenCalledTimes(2);
});

it("RefreshOnChange redraws the page for a new version, but not for the one it was drawn from", async () => {
  refresh.mockClear();
  const { rerender } = render(<RefreshOnChange version={7} />);
  const hear = async (v: string) => { await act(async () => stream().say("message", v)); await wait(6000); };
  await wait(10);
  await hear("7");
  expect(refresh).not.toHaveBeenCalled();
  await hear("8");
  expect(refresh).toHaveBeenCalledTimes(1);
  rerender(<RefreshOnChange version={8} />);
  await hear("8");
  expect(refresh).toHaveBeenCalledTimes(1);
  await hear("9");
  expect(refresh).toHaveBeenCalledTimes(2);
});

it("RefreshOnChange redraws a page that is older than what it hears, or whose version is unknown", async () => {
  for (const version of [6, null]) {
    refresh.mockClear();
    const { unmount } = render(<RefreshOnChange version={version} />);
    await wait(10);
    await act(async () => stream().say("message", "7"));
    await wait(6000);
    expect(refresh).toHaveBeenCalledTimes(1);
    unmount();
    await wait(5000); // the connection lingers a moment
  }
});
