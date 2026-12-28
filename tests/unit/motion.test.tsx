// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { event, standings, teams } from "@/app/preview/sample";
import { AnimatedStandings, ChampionMoment, GambleReveal, GoalMoment, SealGamble, toGoal, useGoals, useOncePerEvent } from "@/components/motion";
import { forgetSeenEvents } from "@/components/motion/use-once-per-event";
import { ScoreDigits, StandingsTable } from "@/components/ui";

const match = { halfLengthS: 780, h2StartedAt: null, goldenStartedAt: null };

const [, , , inter, gooners] = teams;

function setMotion(reduced: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: reduced, media: query, addEventListener() {}, removeEventListener() {} }));
}

/** Node has its own half-built localStorage, which hides the one from jsdom. */
function fakeStorage() {
  const items = new Map<string, string>();
  return {
    getItem: vi.fn((key: string) => items.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => void items.set(key, value)),
    removeItem: vi.fn((key: string) => void items.delete(key)),
  };
}
const blocked = () => { throw new Error("blocked"); };
const broken = { getItem: blocked, setItem: blocked, removeItem: blocked };

beforeEach(() => {
  vi.stubGlobal("sessionStorage", fakeStorage());
  vi.stubGlobal("localStorage", fakeStorage());
  forgetSeenEvents();
  setMotion(false);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("useOncePerEvent", () => {
  const setup = (ids: string[], ready = true) =>
    renderHook(({ ids, ready }) => useOncePerEvent(ids, ready), { initialProps: { ids, ready } });

  it("never plays what was there when the data first loaded", () => {
    const { result, rerender } = setup([], false);
    rerender({ ids: ["a"], ready: false });
    rerender({ ids: ["a", "b"], ready: true });
    expect(result.current).toEqual([]);
    rerender({ ids: ["a", "b", "c"], ready: true });
    expect(result.current).toEqual(["c"]);
  });

  it("adds later arrivals and keeps the same list between them", () => {
    const { result, rerender } = setup(["a"]);
    rerender({ ids: ["a", "b"], ready: true });
    const first = result.current;
    rerender({ ids: ["a", "b"], ready: true });
    expect(result.current).toBe(first);
    rerender({ ids: ["a", "b", "c", "d"], ready: true });
    expect(result.current).toEqual(["b", "c", "d"]);
  });

  it("does not repeat an id that was undone and restored, or that a stale page load had missed", () => {
    const one = setup(["a"]);
    one.rerender({ ids: ["a", "b"], ready: true });
    one.rerender({ ids: ["a"], ready: true });
    one.rerender({ ids: ["a", "b"], ready: true });
    expect(one.result.current).toEqual(["b"]);
    one.unmount();
    const two = setup(["a"]);
    two.rerender({ ids: ["a", "b"], ready: true });
    expect(two.result.current).toEqual([]);
  });

  it("counts what was missed while away as old news", () => {
    const hook = renderHook(({ ids, epoch }) => useOncePerEvent(ids, true, epoch), { initialProps: { ids: ["a"], epoch: 0 } });
    hook.rerender({ ids: ["a", "b"], epoch: 1 });
    expect(hook.result.current).toEqual([]);
    hook.rerender({ ids: ["a", "b", "c"], epoch: 1 });
    expect(hook.result.current).toEqual(["c"]);
  });

  it("still plays once when storage fails or is damaged", () => {
    vi.stubGlobal("sessionStorage", broken);
    const one = setup([]);
    one.rerender({ ids: ["x"], ready: true });
    expect(one.result.current).toEqual(["x"]);
    one.unmount();
    const two = setup([]);
    two.rerender({ ids: ["x"], ready: true });
    expect(two.result.current).toEqual([]);
    vi.stubGlobal("sessionStorage", fakeStorage());
    sessionStorage.setItem("bbc-seen-events", "{oops");
    const three = setup([]);
    three.rerender({ ids: ["y"], ready: true });
    expect(three.result.current).toEqual(["y"]);
  });
});

describe("goals", () => {
  it("words each kind of goal, and gives own goals to the other side", () => {
    expect(toGoal(event("goal", 4, 2, "5:48", "Dipto"), inter, gooners, match)).toMatchObject({ side: "home", headline: "Goal!", detail: "Dipto, 19'" });
    expect(toGoal(event("penalty_goal", 5, 1, "13:10", "Joy"), inter, gooners, match)).toMatchObject({
      side: "away", headline: "Penalty scored", detail: "Joy, 13+1'", spoken: "Goal for Gooners FC. Penalty scored by Joy, minute 13 plus 1.",
    });
    expect(toGoal(event("own_goal", 4, 1, "2:00", "Rick"), inter, gooners, match)).toMatchObject({
      side: "away", headline: "Own goal", detail: "Rick, 3', for Gooners", spoken: "Goal for Gooners FC. Own goal by Rick, minute 3.",
    });
    expect(toGoal(event("goal", 5, 1, "2:00"), inter, gooners, match)).toMatchObject({ detail: "Gooners, 3'", spoken: "Goal for Gooners FC. In minute 3." });
    expect(toGoal(event("penalty_miss", 4, 1, "2:00"), inter, gooners, match)).toBeNull();
    expect(toGoal({ ...event("goal", 4, 1, "2:00"), voided: true }, inter, gooners, match)).toBeNull();
  });

  it("queues goals that arrive together and passes over one that was undone", () => {
    const [a, b, c] = [event("goal", 4, 1, "1:00"), event("goal", 5, 1, "2:00"), event("goal", 4, 1, "3:00")];
    const { result, rerender } = renderHook(({ events }) => useGoals(events, inter, gooners, match, true), { initialProps: { events: [a!] } });
    expect(result.current.goal).toBeNull();
    rerender({ events: [a!, b!, c!] });
    expect(result.current.goal?.id).toBe(b!.id);
    rerender({ events: [a!, { ...b!, voided: true }, c!] });
    expect(result.current.goal?.id).toBe(c!.id);
    act(() => result.current.onDone());
    expect(result.current.goal).toBeNull();
  });

  it("announces the goal and leaves the score as it was", async () => {
    const onDone = vi.fn();
    render(
      <GoalMoment goal={toGoal(event("goal", 4, 1, "2:00", "Dipto"), inter, gooners, match)} onDone={onDone}>
        <ScoreDigits home={2} away={1} homeName="Inter Mommy" awayName="Gooners FC" />
      </GoalMoment>,
    );
    expect(screen.getByRole("status").textContent).toBe("Goal for Inter Mommy. Scored by Dipto, minute 3.");
    await waitFor(() => expect(onDone).toHaveBeenCalledOnce(), { timeout: 4000 });
    const digit = document.querySelector<HTMLElement>('[data-side="home"]')!;
    expect(digit.textContent).toBe("2");
    expect(digit.style.transform + digit.style.opacity).toBe("");
  });
});

describe("with reduced motion", () => {
  beforeEach(() => setMotion(true));

  it("shows both gambles at once and says them", async () => {
    const onDone = vi.fn();
    render(<GambleReveal onDone={onDone} gambles={[{ id: "a", team: inter, pick: "win" }, { id: "b", team: gooners, pick: "loss" }]} />);
    await waitFor(() => expect(onDone).toHaveBeenCalledOnce(), { timeout: 500 });
    expect(screen.getByRole("status").textContent).toBe("Inter Mommy opened their gamble: we win.Gooners FC opened their gamble: we lose.");
    expect(screen.queryByRole("button", { name: "Tap to skip" })).toBeNull();
  });

  it("seals at once", async () => {
    const onDone = vi.fn();
    render(<SealGamble team={inter} pick="win" onDone={onDone} />);
    await waitFor(() => expect(onDone).toHaveBeenCalledOnce(), { timeout: 500 });
    expect(screen.getByRole("status").textContent).toBe("Inter Mommy's gamble is sealed.");
  });

  it("crowns the champions without confetti", () => {
    const onDone = vi.fn();
    render(<ChampionMoment team={inter} onDone={onDone} />);
    expect(onDone).toHaveBeenCalledOnce();
    expect(screen.getByRole("heading", { name: "Inter Mommy" })).toBeTruthy();
    expect(screen.queryByTestId("confetti")).toBeNull();
  });

  it("changes the table without counting", () => {
    const table = (rows: typeof standings) => <AnimatedStandings rows={rows}><StandingsTable rows={rows} teams={[...teams]} /></AnimatedStandings>;
    const { rerender } = render(table(standings));
    rerender(table(standings.map((r, i) => (i ? r : { ...r, points: 20 }))));
    expect(document.querySelector('[data-team-id="4"]')!.lastElementChild!.textContent).toBe("20");
  });
});

describe("GambleReveal", () => {
  it("waits for a press when asked to, and can be skipped", async () => {
    const onDone = vi.fn();
    render(<GambleReveal autoPlay={false} onDone={onDone} gambles={[{ id: "a", team: inter, pick: "loss" }]} />);
    expect(screen.getByRole("status").textContent).toBe("");
    fireEvent.click(screen.getByRole("button", { name: "Open the gamble" }));
    fireEvent.click(screen.getByRole("button", { name: "Tap to skip" }));
    await waitFor(() => expect(onDone).toHaveBeenCalledOnce(), { timeout: 500 });
    expect(screen.getByRole("status").textContent).toBe("Inter Mommy opened their gamble: we lose.");
  });
});

describe("AnimatedStandings", () => {
  it("counts points to the new value, even when a second change interrupts", async () => {
    const table = (points: number) => {
      const rows = standings.map((r, i) => (i ? r : { ...r, points }));
      return <AnimatedStandings rows={rows}><StandingsTable rows={rows} teams={[...teams]} /></AnimatedStandings>;
    };
    const cell = () => document.querySelector('[data-team-id="4"]')!.lastElementChild!.textContent;
    const { rerender } = render(table(4));
    rerender(table(12));
    expect(cell()).toBe("4");
    rerender(table(-2));
    await waitFor(() => expect(cell()).toBe("\u22122"), { timeout: 2000 });
  });
});
