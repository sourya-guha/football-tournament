import type { LiveSnapshot, Match } from "@/lib/types";
import { expectedAt, inOrder, isLive, winnerOf } from "./helpers";

export type HomeState =
  /** No fixtures loaded. */
  | { kind: "empty" }
  | { kind: "before"; next: Match; nextAt: string }
  | { kind: "live"; match: Match; next: Match | null; nextAt: string | null }
  | { kind: "between"; last: Match; next: Match; nextAt: string }
  | { kind: "break"; label: string; last: Match; next: Match; nextAt: string }
  /** `championId` is null only if the final somehow has no winner. */
  | { kind: "finished"; final: Match; championId: number | null };

/** Decides what leads the home page (DESIGN.md section 6). */
export function chooseHomeState(snapshot: LiveSnapshot, nowMs: number): HomeState {
  const matches = inOrder(snapshot.matches);
  const next = matches.find((m) => m.status === "scheduled") ?? null;
  const nextAt = next && expectedAt(next, snapshot.schedule);

  const live = matches.find(isLive);
  if (live) return { kind: "live", match: live, next, nextAt };

  const final = matches.findLast((m) => m.stage === "final");
  if (final?.status === "finished") return { kind: "finished", final, championId: winnerOf(final, snapshot.scores[final.id]) };

  const last = latestFinished(snapshot, matches);
  if (!next || !nextAt) return last ? { kind: "finished", final: last, championId: null } : { kind: "empty" };

  // A walkover can be declared before the day begins; that alone does not end the countdown.
  const kickedOff = matches.some((m) => m.h1StartedAt !== null);
  if (!last || (!kickedOff && nowMs < Date.parse(nextAt) && nowMs < Date.parse(matches[0]!.plannedAt))) {
    return { kind: "before", next, nextAt };
  }
  if (next.breakBeforeMin > 0 && next.breakLabel) return { kind: "break", label: next.breakLabel, last, next, nextAt };
  return { kind: "between", last, next, nextAt };
}

function latestFinished(snapshot: LiveSnapshot, matches: Match[]): Match | null {
  const finished = matches.filter((m) => m.status === "finished");
  const current = finished.find((m) => m.id === snapshot.current?.matchId);
  if (current) return current;
  const endMs = (m: Match) => (m.finishedAt === null ? 0 : Date.parse(m.finishedAt));
  return finished.sort((a, b) => endMs(a) - endMs(b) || a.id - b.id).at(-1) ?? null;
}
