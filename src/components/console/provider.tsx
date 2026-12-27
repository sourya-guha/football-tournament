"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import type { QueueSnapshot } from "@/lib/offline/queue";
import { queueStatusText, useQueue, useQueueStatus } from "@/lib/offline/use-queue";
import { onPitch } from "@/lib/tournament";
import type { MatchEvent, Player, Team } from "@/lib/types";
import { useToast } from "@/components/ui";
import { applyQueue, type Merged } from "./merge";
import { ConsoleStore, type StoreSnapshot } from "./store";
import type { ConsoleState } from "./types";

const StoreContext = createContext<ConsoleStore | null>(null);

/** Keeps the queue running on every console page, so nothing waits because the organizer moved to another match. */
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

export interface MatchView extends Merged {
  state: ConsoleState;
  home: Team | null;
  away: Team | null;
  player: (id: string | null) => Player | null;
  /** On the pitch now, by jersey number. */
  pitch: (teamId: number) => Player[];
  /** Everyone else who may still come on. Players who arrive late count too, line-up or not. */
  bench: (teamId: number) => Player[];
  sentOff: (teamId: number) => Player[];
}

const byNumber = (a: Player, b: Player) => a.jerseyNo - b.jerseyNo;

export function buildView(state: ConsoleState, merged: Merged): MatchView {
  const { match, events } = merged;
  const everyone = new Map([...state.removedPlayers, ...state.players].map((p) => [p.id, p]));
  const pitch = onPitch(match, state.lineups, events);
  const on = new Set([...pitch.home.playerIds, ...pitch.away.playerIds]);
  const off = new Set(events.filter((e: MatchEvent) => !e.voided && e.type === "red").map((e) => e.playerId));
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
    bench: (teamId) => pick(benched, teamId),
    sentOff: (teamId) => state.players.filter((p) => off.has(p.id) && p.teamId === teamId).sort(byNumber),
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
  return useMemo(() => (state ? buildView(state, applyQueue(state, items, retryVersions)) : null), [state, items, retryVersions]);
}
