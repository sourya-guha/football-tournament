// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tournamentAt } from "@/app/preview/views/sample";
import { useMatchDetail } from "@/components/live/use-match-detail";
import type { MatchDetail } from "@/lib/match-detail";
import type { LiveSnapshot } from "@/lib/types";

const later = (s: LiveSnapshot, sec: number): LiveSnapshot => ({ ...s, serverNow: new Date(Date.parse(s.serverNow) + sec * 1000).toISOString() });
const detailAt = (serverNow: string, matchId = 1): MatchDetail => ({ serverNow, matchId, events: [], lineups: [], players: [], formerPlayers: [] });

let answers: string[];
const fetchMock = vi.fn(async () => {
  const at = answers.shift();
  return at ? Response.json(detailAt(at)) : new Response(null, { status: 503 });
});
beforeEach(() => {
  answers = [];
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const setup = async (snapshot: LiveSnapshot, id: number | null = 1, initial: MatchDetail | null = detailAt(snapshot.serverNow)) => {
  const hook = renderHook(({ s }) => useMatchDetail(id, s, initial), { initialProps: { s: snapshot } });
  await act(async () => {});
  return { ...hook, show: async (s: LiveSnapshot) => { hook.rerender({ s }); await act(async () => {}); } };
};

describe("useMatchDetail", () => {
  it("asks on every poll while the match is live", async () => {
    const { snapshot } = tournamentAt("09:40");
    answers = [snapshot.serverNow, later(snapshot, 5).serverNow];
    const { show, result } = await setup(snapshot);
    await show(later(snapshot, 5));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.current?.serverNow).toBe(later(snapshot, 5).serverNow);
  });

  it("stays quiet for a match that is not changing", async () => {
    const { snapshot } = tournamentAt("10:20");
    const { show } = await setup(snapshot);
    await show(later(snapshot, 5));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("after a late correction, asks until the answer is newer than the change", async () => {
    const { snapshot } = tournamentAt("10:20");
    const { show, result } = await setup(snapshot);
    const corrected = { ...snapshot, scores: { ...snapshot.scores, 1: { home: 3, away: 1, shootoutHome: 0, shootoutAway: 0 } } };
    // A failure, then an answer cached before the change, then a fresh one.
    answers = ["", later(snapshot, 4).serverNow, later(snapshot, 15).serverNow];
    for (const sec of [5, 10, 15, 20, 25]) await show(later(corrected, sec));
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(result.current?.serverNow).toBe(later(snapshot, 15).serverNow);
  });

  it("fetches when nothing was given, and does nothing without a match", async () => {
    const { snapshot } = tournamentAt("18:40");
    answers = [later(snapshot, 5).serverNow];
    const { result } = await setup(snapshot, 13, null);
    expect(result.current).not.toBeNull();
    fetchMock.mockClear();
    await setup(snapshot, null, null);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("asks again by itself after an old answer, because the next snapshot can be a minute away", async () => {
    const { snapshot } = tournamentAt("09:40");
    const { show, result } = await setup({ ...snapshot, version: 1 } as LiveSnapshot);
    fetchMock.mockClear();
    vi.useFakeTimers();
    try {
      answers = [later(snapshot, 29).serverNow, later(snapshot, 33).serverNow];
      await show({ ...later(snapshot, 30), version: 2 } as LiveSnapshot); // a line-up change: match and score look the same
      expect(fetchMock).toHaveBeenCalledTimes(1);
      await act(() => vi.advanceTimersByTimeAsync(2000));
      expect(result.current?.serverNow).toBe(later(snapshot, 33).serverNow);
      await act(() => vi.advanceTimersByTimeAsync(20_000));
      expect(fetchMock).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
