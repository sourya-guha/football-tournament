"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import type { QueueSnapshot } from "@/lib/offline/queue";
import { queueStatusText, useQueue, useQueueStatus } from "@/lib/offline/use-queue";
import { onPitch, replayKeepers } from "@/lib/tournament";
import type { Player, Team } from "@/lib/types";
import { useToast } from "@/components/ui";
import { applyQueue, type Merged } from "./merge";
import { ConsoleStore, type StoreSnapshot } from "./store";
import type { ConsoleState } from "./types";

const StoreContext = createContext<ConsoleStore | null>(null);

/** Keeps the queue running on every console page, so nothing waits because the admin moved to another match. */
export function ConsoleProvider({ children }: { children: ReactNode }) {
  const [store] = useState(() => new ConsoleStore());
  useQueue(store.queue);
  const { notice } = useStoreSnapshot(store);
  const toast = useToast();
  useEffect(() => {
    if (notice) toast(notice.text);
  }, [notice, toast]);
  return <StoreContext value={store}>{children}</StoreContext>;
}

export function useStore(): ConsoleStore {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useStore needs ConsoleProvider, which the console layout adds");
  return store;
}

const useStoreSnapshot = (store: ConsoleStore): StoreSnapshot =>
  useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);

export interface Connection extends QueueSnapshot {
  /** Whether changes that need the server can be tried now. */
  connected: boolean;
  blocked: StoreSnapshot["blocked"];
  text: string;
}

export function useConnection(): Connection {
  const store = useStore();
  const queue = useQueueStatus(store.queue);
  const { reachable, blocked } = useStoreSnapshot(store);
  const connected = queue.online && reachable;
  const waiting = queue.waiting > 0 ? ` (${queue.waiting} waiting)` : "";
  return { ...queue, connected, blocked, text: connected ? queueStatusText(queue) : `Offline, still recording${waiting}` };
}

/** Server time, for display only. Ticks a few times a second and does not touch the rest of the screen. */
export function useServerNow(initial: string): number {
  const store = useStore();
  return useSyncExternalStore(
    useCallback((tick: () => void) => {
      const timer = setInterval(tick, 200);
      return () => clearInterval(timer);
    }, []),
    () => Math.floor(store.now() / 200) * 200,
    () => Date.parse(initial),
  );
}

/** The same, by the second, and standing still while it isn't needed. */
function useServerSecond(initial: string | null, needed: boolean): number {
  const store = useStore();
  return useSyncExternalStore(
    useCallback((tick: () => void) => {
      if (!needed) return () => {};
      const timer = setInterval(tick, 500);
      return () => clearInterval(timer);
    }, [needed]),
    () => (needed ? Math.floor(store.now() / 1000) * 1000 : 0),
    () => (needed && initial ? Date.parse(initial) : 0),
  );
}

export interface MatchView extends Merged {
  state: ConsoleState;
  home: Team | null;
  away: Team | null;
  player: (id: string | null) => Player | null;
  /** On the pitch now, by jersey number. */
  pitch: (teamId: number) => Player[];
  /** Who is in goal now, or null after a red card until someone takes the place. */
  keeper: (teamId: number) => string | null;
  /** Everyone else who may still come on. Players who arrive late count too, line-up or not. */
  bench: (teamId: number) => Player[];
  /** Places lost to a red card and still empty, and how much longer they must stay so. */
  suspended: (teamId: number) => { player: Player; leftMs: number }[];
}

const byNumber = (a: Player, b: Player) => a.jerseyNo - b.jerseyNo;

export function buildView(state: ConsoleState, merged: Merged, nowMs: number): MatchView {
  const { match, events } = merged;
  const everyone = new Map([...state.removedPlayers, ...state.players].map((p) => [p.id, p]));
  const pitch = onPitch(match, state.lineups, events, nowMs);
  const keepers = replayKeepers(match, state.lineups, events);
  const on = new Set([...pitch.home.playerIds, ...pitch.away.playerIds]);
  const suspended = [...pitch.home.suspended, ...pitch.away.suspended];
  const off = new Set(suspended.map((s) => s.playerId));
  const pick = (ids: Iterable<string>, teamId: number) =>
    [...ids].flatMap((id) => everyone.get(id) ?? []).filter((p) => p.teamId === teamId).sort(byNumber);
  const benched = state.players.filter((p) => !on.has(p.id) && !off.has(p.id)).map((p) => p.id);
  return {
    ...merged,
    state,
    home: state.teams.find((t) => t.id === match.homeTeamId) ?? null,
    away: state.teams.find((t) => t.id === match.awayTeamId) ?? null,
    player: (id) => (id === null ? null : (everyone.get(id) ?? null)),
    pitch: (teamId) => pick(on, teamId),
    keeper: (teamId) => keepers.get(teamId) ?? null,
    bench: (teamId) => pick(benched, teamId),
    suspended: (teamId) => suspended.flatMap(({ playerId, leftMs }) => {
      const player = everyone.get(playerId);
      return player?.teamId === teamId ? [{ player, leftMs }] : [];
    }),
  };
}

/** Null only when the server gave nothing and this laptop has no saved copy. */
export function useMatchView(matchId: number, initial: ConsoleState | null): MatchView | null {
  const store = useStore();
  const { matches, retryVersions } = useStoreSnapshot(store);
  const { items } = useQueueStatus(store.queue);
  useEffect(() => {
    store.seed(matchId, initial);
    return store.watch(matchId);
  }, [store, matchId, initial]);

  const state = matches.get(matchId) ?? initial;
  const merged = useMemo(() => (state ? applyQueue(state, items, retryVersions) : null), [state, items, retryVersions]);
  // Only the countdown after a red card depends on the time, so without one the screen isn't drawn again each second.
  const second = useServerSecond(state?.serverNow ?? null, merged?.events.some((e) => e.type === "red" && !e.voided) ?? false);
  return useMemo(() => (state && merged ? buildView(state, merged, second) : null), [state, merged, second]);
}
