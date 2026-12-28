"use client";

import { useEffect, useEffectEvent } from "react";
import { useToast } from "@/components/ui";
import type { NewQueueItem } from "@/lib/offline/queue";
import { matchClock } from "@/lib/tournament";
import type { MatchEvent } from "@/lib/types";
import { recordItem, type ClockKind, type EventFields } from "./merge";
import { useStore, type MatchView } from "./provider";
import { readShortcut, type Shortcut } from "./shortcuts";

/** When something happened, read from the clock at the moment of the tap. */
export type Stamp = Pick<MatchEvent, "half" | "clockMs" | "occurredAt">;

const mineKey = (matchId: number) => `bbc-console-mine-${matchId}`;
function readMine(matchId: number): string[] {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(mineKey(matchId)) ?? "[]");
    return Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}
function writeMine(matchId: number, ids: string[]) {
  try {
    localStorage.setItem(mineKey(matchId), JSON.stringify(ids.slice(-300)));
  } catch {
    // Only Ctrl+Z depends on this; every event can still be undone from the list.
  }
}

/** Everything here is saved on this laptop first and sent when it can be. */
export function useRecorder(view: MatchView) {
  const store = useStore();
  const toast = useToast();
  const { match, events } = view;

  async function save(item: NewQueueItem): Promise<boolean> {
    try {
      await store.enqueue(item);
      return true;
    } catch {
      toast("This laptop couldn't save that. Write it down, then free some disk space or use another laptop.", "error");
      return false;
    }
  }

  function stamp(): Stamp {
    const now = store.now();
    const occurredAt = new Date(now).toISOString();
    if (match.status === "penalties" && match.h2StartedAt) {
      // Kicks keep counting from the second half, so they stay in order, like the Golden Period.
      return { half: 2, clockMs: Math.max(0, Math.floor(now - Date.parse(match.h2StartedAt))), occurredAt };
    }
    const { half, elapsedMs } = matchClock(match, now);
    return { half, clockMs: Math.floor(elapsedMs), occurredAt };
  }

  function record(fields: Omit<EventFields, "half" | "clockMs">, at: Stamp): string {
    const event: MatchEvent = { ...fields, ...at, clockMs: Math.min(at.clockMs, 14_400_000), id: crypto.randomUUID(), matchId: match.id, voided: false };
    writeMine(match.id, [...readMine(match.id), event.id]);
    void save(recordItem(event));
    return event.id;
  }

  const edit = (eventId: string, fields: EventFields) =>
    save({ kind: "edit_event", matchId: match.id, payload: { eventId, ...fields } });

  function undo(event: MatchEvent) {
    writeMine(match.id, readMine(match.id).filter((id) => id !== event.id));
    void save({ kind: "void_event", matchId: match.id, payload: { eventId: event.id } });
  }

  function restore(event: MatchEvent) {
    writeMine(match.id, [...readMine(match.id), event.id]);
    void save({ kind: "restore_event", matchId: match.id, payload: { eventId: event.id } });
  }

  /** The last thing recorded on this laptop, never another laptop's. */
  function undoLast(): MatchEvent | null {
    const mine = readMine(match.id);
    const last = mine.reverse().map((id) => events.find((e) => e.id === id)).find((e) => e && !e.voided);
    if (!last) {
      toast("Nothing recorded on this laptop is left to undo.");
      return null;
    }
    undo(last);
    return last;
  }

  const clock = (kind: ClockKind) =>
    save({ kind, matchId: match.id, payload: { expectedVersion: match.version, occurredAt: new Date(store.now()).toISOString() } });

  const stoppage = (half: 1 | 2, seconds: number) =>
    save({ kind: "set_stoppage", matchId: match.id, payload: { expectedVersion: match.version, half, seconds } });

  return { stamp, record, edit, undo, restore, undoLast, clock, stoppage };
}
export type Recorder = ReturnType<typeof useRecorder>;

/** Shortcuts for the whole window. Silent while typing in a field or while a dialog is open. */
export function useShortcuts(handle: (shortcut: Shortcut) => boolean) {
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.defaultPrevented || document.querySelector("dialog[open]")) return;
    const shortcut = readShortcut(e);
    if (shortcut && handle(shortcut)) e.preventDefault();
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
}

