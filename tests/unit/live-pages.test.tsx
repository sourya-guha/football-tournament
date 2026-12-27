// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tournamentAt } from "@/app/preview/views/sample";
import { LiveHome, LiveMatches, LiveTable } from "@/components/live/live-pages";
import { AnimatedStandings } from "@/components/motion";
import { forgetIntro } from "@/components/motion/intro-gate";
import { forgetSeenEvents } from "@/components/motion/use-once-per-event";
import type { LiveSnapshot } from "@/lib/types";

const live = vi.hoisted(() => ({ state: {} as { snapshot: LiveSnapshot; offsetMs: number; staleSinceMs: null; epoch: number } }));
vi.mock("@/components/live/live-provider", () => ({ useLive: () => live.state }));

/** A copy each time, as every poll brings. */
const show = (snapshot: LiveSnapshot, epoch = 0) => {
  live.state = { snapshot: structuredClone(snapshot), offsetMs: 0, staleSinceMs: null, epoch };
};
function store(entries: Record<string, string>) {
  const items = new Map(Object.entries(entries));
  return { getItem: (k: string) => items.get(k) ?? null, setItem: (k: string, v: string) => void items.set(k, v), removeItem: (k: string) => void items.delete(k) };
}

beforeEach(() => {
  forgetSeenEvents();
  forgetIntro();
  vi.stubGlobal("matchMedia", (media: string) => ({ matches: true, media, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("sessionStorage", store({}));
  vi.stubGlobal("localStorage", store({ "bbc-intro-seen": "1" }));
  vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 503 })));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const statuses = () => screen.queryAllByRole("status").map((el) => el.textContent).join(" ");
const withoutLastGoal = (s: LiveSnapshot): LiveSnapshot => {
  const goals = s.current!.events.filter((e) => e.type === "goal");
  return { ...s, current: { ...s.current!, events: s.current!.events.filter((e) => e !== goals.at(-1)) } };
};

describe("home", () => {
  const { snapshot } = tournamentAt("09:45");
  const before = withoutLastGoal(snapshot);

  it("announces a goal that comes in, but none that was there or was missed while away", async () => {
    show(before);
    const page = render(<LiveHome championSquad={[]} />);
    await act(async () => {});
    expect(statuses()).not.toContain("Goal for");
    show(snapshot);
    await act(async () => page.rerender(<LiveHome championSquad={[]} />));
    expect(statuses()).toContain("Goal for");
    page.unmount();

    forgetSeenEvents();
    vi.stubGlobal("sessionStorage", store({}));
    show(before);
    const away = render(<LiveHome championSquad={[]} />);
    await act(async () => {});
    show(snapshot, 1);
    await act(async () => away.rerender(<LiveHome championSquad={[]} />));
    expect(statuses()).not.toContain("Goal for");
  });

  it("opens a gamble once, at half time only", async () => {
    expect(snapshot.matches[0]!.status).toBe("half_time");
    show({ ...snapshot, openedGambles: [] });
    const page = render(<LiveHome championSquad={[]} />);
    await act(async () => {});
    show(snapshot);
    await act(async () => page.rerender(<LiveHome championSquad={[]} />));
    await waitFor(() => expect(statuses()).toContain("opened their gamble"));
    show({ ...snapshot, matches: snapshot.matches.map((m) => (m.id === 1 ? { ...m, status: "second_half" } : m)) });
    await act(async () => page.rerender(<LiveHome championSquad={[]} />));
    expect(statuses()).not.toContain("opened their gamble");
    page.unmount();
    show(snapshot);
    render(<LiveHome championSquad={[]} />);
    await act(async () => {});
    expect(statuses()).not.toContain("opened their gamble");
  });

  it("holds the champion back only on a device that has not seen the ceremony", async () => {
    show(tournamentAt("18:40").snapshot);
    const html = renderToString(<LiveHome championSquad={[]} />);
    expect(html).toContain("bbc-champion-seen");
    expect(html).toContain("bbc-intro-seen");
    render(<LiveHome championSquad={[]} />);
    await act(async () => {});
    expect(localStorage.getItem("bbc-champion-seen")).toBe("4");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Inter Mommy");
  });
});

describe("table and bracket", () => {
  it("only gives the table new rows when something in it changed", async () => {
    const { snapshot } = tournamentAt("10:20");
    const seen = new Set<unknown>();
    const original = AnimatedStandings.prototype.render;
    vi.spyOn(AnimatedStandings.prototype, "render").mockImplementation(function (this: AnimatedStandings) {
      seen.add(this.props.rows);
      return original.call(this);
    });
    show(snapshot);
    const page = render(<LiveTable />);
    show(snapshot);
    page.rerender(<LiveTable />);
    expect(seen.size).toBe(1);
    show({ ...snapshot, standings: snapshot.standings.map((r, i) => (i ? r : { ...r, points: r.points + 4 })) });
    page.rerender(<LiveTable />);
    expect(seen.size).toBe(2);
  });

  it("says who reached a new place, and only while the page is open", async () => {
    const { snapshot } = tournamentAt("17:04");
    const ids = (s: LiveSnapshot) => s.matches.map((m) => (m.id === 10 ? { ...m, status: "second_half" as const, finishedAt: null } : m));
    show({ ...snapshot, matches: ids(snapshot) });
    const page = render(<LiveMatches />);
    await act(async () => {});
    expect(statuses()).not.toContain("the Final");
    show(snapshot);
    await act(async () => page.rerender(<LiveMatches />));
    expect(statuses()).toContain("Inter Mommy are in the Final.");
    page.unmount();
    render(<LiveMatches />);
    await act(async () => {});
    expect(statuses()).not.toContain("the Final");
  });
});
