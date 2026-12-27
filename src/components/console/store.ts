import { createQueue, type NewQueueItem, type OfflineQueue, type QueueItem, type SendResult } from "@/lib/offline/queue";
import { estimateServerOffset, type ServerTimeSample } from "@/lib/tournament";
import type { LineupEntry, Match, MatchEvent, OpenedGamble, Player } from "@/lib/types";
import { alreadyDone, isClockKind } from "./merge";
import type { ActResult, ConsoleState, ServerResult, SyncResult } from "./types";

export interface StoreSnapshot {
  matches: ReadonlyMap<number, ConsoleState>;
  /** False after a failed request, until one gets through. */
  reachable: boolean;
  /** Set when the server says this browser may not record. Queued changes are kept. */
  blocked: "not_signed_in" | "not_allowed" | null;
  /** Something another laptop did, to be explained once. */
  notice: { id: number; text: string } | null;
  retryVersions: ReadonlyMap<string, number>;
}

const EMPTY: StoreSnapshot = { matches: new Map(), reachable: true, blocked: null, notice: null, retryVersions: new Map() };
const POLL_MS = 2_000;
const TIMEOUT_MS = 8_000;
const ACT_TIMEOUT_MS = 15_000;
const SAMPLES = 15;

const PHASE: Record<Match["status"], string> = {
  scheduled: "back to not started", first_half: "in the first half", half_time: "at half time",
  second_half: "in the second half", penalties: "on penalties", finished: "finished",
};

const cacheKey = (matchId: number) => `bbc-console-match-${matchId}`;
const withoutTime = (s: ConsoleState) => JSON.stringify({ ...s, serverNow: "" });

const UNREACHABLE = "No answer from the server. Check the connection and try again.";

/**
 * Everything the console knows outside React: the last answer from the server for each match, the server's
 * clock, and the queue of changes to send. The screen combines these with `applyQueue`.
 */
export class ConsoleStore {
  readonly queue: OfflineQueue;
  private snapshot = EMPTY;
  private readonly listeners = new Set<() => void>();
  private samples: ServerTimeSample[] = [];
  private offsetMs = 0;
  /** Counts answers to our own changes. A poll that started before one is older than the screen. */
  private changes = 0;
  private notices = 0;
  /** Changes of our own that are waiting for an answer. */
  private acting = 0;

  constructor() {
    this.queue = createQueue({
      send: (item, signal) => this.send(item, signal),
      beforeSend: (item) => {
        const expectedVersion = this.snapshot.retryVersions.get(item.id);
        return expectedVersion === undefined ? item : ({ ...item, payload: { ...item.payload, expectedVersion } } as QueueItem);
      },
    });
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  getSnapshot = (): StoreSnapshot => this.snapshot;
  getServerSnapshot = (): StoreSnapshot => EMPTY;

  /** The server's time in ms, estimated. */
  now = (): number => Date.now() + this.offsetMs;

  // Server state

  /** Takes the state the page came with, or the copy on this laptop if the page came without one. */
  seed(matchId: number, initial: ConsoleState | null): void {
    const known = this.snapshot.matches.get(matchId);
    if (initial) {
      this.sample(initial.serverNow);
      if (!known || Date.parse(initial.serverNow) > Date.parse(known.serverNow)) this.put(initial);
    } else if (!known) {
      const saved = this.readCache(matchId);
      if (!saved) return;
      if (this.samples.length === 0) this.offsetMs = saved.offsetMs;
      this.put(saved.state);
    }
  }

  /** Polls until the returned function is called. */
  watch(matchId: number): () => void {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const loop = async () => {
      clearTimeout(timer);
      await this.refresh(matchId);
      clearTimeout(timer);
      if (!stopped) timer = setTimeout(loop, POLL_MS);
    };
    const now = () => void loop();
    void loop();
    window.addEventListener("online", now);
    return () => {
      stopped = true;
      clearTimeout(timer);
      window.removeEventListener("online", now);
    };
  }

  /** Resolves to false when the server could not be asked. */
  async refresh(matchId: number): Promise<boolean> {
    const changes = this.changes;
    let result: ServerResult<ConsoleState>;
    try {
      const response = await fetch(`/console/state?match=${matchId}`, { cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
      result = (await response.json()) as ServerResult<ConsoleState>;
    } catch {
      this.set({ reachable: false });
      return false;
    }
    if (!result.ok) {
      this.answered(result);
      return false;
    }
    this.sample(result.data.serverNow);
    this.answered(result);
    if (changes === this.changes) this.receive(result.data);
    return true;
  }

  private receive(state: ConsoleState): void {
    const before = this.snapshot.matches.get(state.match.id);
    if (before && withoutTime(before) === withoutTime(state)) return;
    const ours = this.acting > 0 || this.queue.getSnapshot().items.some((i) => i.matchId === state.match.id && isClockKind(i.kind));
    if (before && before.match.version !== state.match.version && !ours) {
      this.notify(`Another laptop changed this match. It is now ${PHASE[state.match.status]}.`);
    }
    this.put(state);
  }

  private put(state: ConsoleState): void {
    this.set({ matches: new Map(this.snapshot.matches).set(state.match.id, state) });
    try {
      localStorage.setItem(cacheKey(state.match.id), JSON.stringify({ state, offsetMs: this.offsetMs }));
    } catch {
      // Full or blocked. The queue has its own storage; only a reload while offline would show less.
    }
  }

  private readCache(matchId: number): { state: ConsoleState; offsetMs: number } | null {
    try {
      const saved = JSON.parse(localStorage.getItem(cacheKey(matchId)) ?? "null");
      return saved?.state?.match?.id === matchId ? saved : null;
    } catch {
      return null;
    }
  }

  /** Puts the answer to one of our own changes on screen without waiting for the next poll. */
  private patch(matchId: number, change: (state: ConsoleState) => ConsoleState): void {
    this.changes++;
    const state = this.snapshot.matches.get(matchId);
    if (state) this.put(change(state));
  }
  mergeMatch(match: Match): void {
    this.patch(match.id, (s) => (match.version < s.match.version ? s : { ...s, match }));
  }
  private mergeEvent(event: MatchEvent): void {
    this.patch(event.matchId, (s) => ({ ...s, events: [...s.events.filter((e) => e.id !== event.id), event] }));
  }
  mergeLineup(matchId: number, teamId: number, entries: LineupEntry[]): void {
    this.patch(matchId, (s) => ({ ...s, lineups: [...s.lineups.filter((l) => l.teamId !== teamId), ...entries] }));
  }
  mergePlayer(matchId: number, player: Player): void {
    this.patch(matchId, (s) => ({ ...s, players: [...s.players.filter((p) => p.id !== player.id), player] }));
  }
  mergeGamble(gamble: OpenedGamble): void {
    this.patch(gamble.matchId, (s) => ({
      ...s,
      openedGambles: [...s.openedGambles.filter((g) => g.teamId !== gamble.teamId), gamble],
      unopenedTeamIds: s.unopenedTeamIds?.filter((id) => id !== gamble.teamId) ?? null,
    }));
  }

  // Sending

  private async send(item: QueueItem, signal: AbortSignal): Promise<SendResult> {
    const { id, kind, matchId, payload } = item;
    const response = await fetch("/console/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, kind, matchId, payload }),
      signal,
    });
    const result = (await response.json()) as SyncResult; // a Wi-Fi login page fails here, like being offline
    this.checkAccess(result);
    if (result.ok) {
      if ("event" in result.data) this.mergeEvent(result.data.event);
      else this.mergeMatch(result.data.match);
      return { ok: true };
    }
    const { code, error } = result;
    if (code === "server_error" || code === "not_signed_in" || code === "not_allowed") return { ok: false, error, retryable: true };
    if (isClockKind(kind)) {
      if (!(await this.refresh(matchId))) return { ok: false, error: UNREACHABLE, retryable: true };
      const status = this.snapshot.matches.get(matchId)?.match.status;
      if (code === "stale_version" && status && alreadyDone(kind, status)) {
        this.notify(`Another laptop had already recorded that, so yours was not needed. The match is ${PHASE[status]}.`);
        return { ok: true };
      }
    }
    return { ok: false, error, retryable: false };
  }

  /** Rejects if the change could not be saved on this laptop. */
  enqueue(item: NewQueueItem): Promise<QueueItem> {
    return this.queue.enqueue(item);
  }

  /** The organizer has seen the match as it is now and still wants this change, so it may use that version. */
  async retry(item: QueueItem): Promise<void> {
    const version = this.snapshot.matches.get(item.matchId)?.match.version;
    if (isClockKind(item.kind) && version !== undefined) {
      this.set({ retryVersions: new Map(this.snapshot.retryVersions).set(item.id, version) });
    }
    await this.queue.retry(item.id);
  }

  /** Runs a change that needs a connection. Never throws. */
  async act<T>(matchId: number | null, work: () => Promise<ServerResult<T>>): Promise<ActResult<T>> {
    let result: ServerResult<T>;
    this.acting++;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      result = await Promise.race([
        work(),
        new Promise<never>((_, reject) => {
          timeout = setTimeout(() => reject(new Error("timeout")), ACT_TIMEOUT_MS);
        }),
      ]);
    } catch {
      this.set({ reachable: false });
      if (matchId !== null) void this.refresh(matchId); // it may have gone through all the same
      return { ok: false, code: "offline", error: UNREACHABLE };
    } finally {
      clearTimeout(timeout);
      this.acting--;
    }
    this.checkAccess(result);
    if (!result.ok && matchId !== null) await this.refresh(matchId);
    return result;
  }

  /** Sends the code once and forgets it. It never touches the queue, the cache or a URL. */
  openGamble(matchId: number, teamId: number, code: string): Promise<ActResult<OpenedGamble>> {
    return this.act(matchId, async () => {
      const response = await fetch("/console/open-gamble", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId, teamId, code }),
      });
      return (await response.json()) as ServerResult<OpenedGamble>;
    });
  }

  // Status

  private checkAccess(result: { ok: true } | { ok: false; code: string }): void {
    const code = result.ok ? null : result.code;
    this.set({ blocked: code === "not_signed_in" || code === "not_allowed" ? code : null });
  }

  /** The poll decides whether the server can be reached, and wakes a queue that is waiting to try again. */
  private answered(result: { ok: true } | { ok: false; code: string }): void {
    const reachable = result.ok || result.code !== "server_error";
    const back = reachable && (!this.snapshot.reachable || !this.queue.getSnapshot().online);
    this.set({ reachable });
    if (reachable) this.checkAccess(result);
    // The queue may be waiting up to 30 seconds before its next try.
    const next = this.queue.getSnapshot().items.find((i) => i.state === "waiting");
    if (back && next) void this.queue.retry(next.id);
  }

  private notify(text: string): void {
    this.set({ notice: { id: ++this.notices, text } });
  }

  private sample(serverNow: string): void {
    this.samples = [...this.samples, { serverNow, receivedAtMs: Date.now() }].slice(-SAMPLES);
    this.offsetMs = estimateServerOffset(this.samples);
  }

  private set(change: Partial<StoreSnapshot>): void {
    const keys = Object.keys(change) as (keyof StoreSnapshot)[];
    if (keys.every((k) => this.snapshot[k] === change[k])) return;
    this.snapshot = { ...this.snapshot, ...change };
    for (const listener of this.listeners) listener();
  }
}
