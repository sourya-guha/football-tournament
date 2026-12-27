"use client";

import { useEffect, useRef, useState } from "react";
import type { MatchDetail } from "@/lib/match-detail";
import type { LiveSnapshot } from "@/lib/types";
import { isLive } from "../views/helpers";

const TIMEOUT_MS = 8000;
/** Servers may answer from data this old. */
const SERVER_CACHE_MS = 1000;

/**
 * Keeps one match's events, line-ups and squads in step with the snapshot. Asks again on every poll while
 * the match is live, and after any change to it until the answer is newer than that change. Null: do nothing.
 */
export function useMatchDetail(matchId: number | null, snapshot: LiveSnapshot, initial: MatchDetail | null = null): MatchDetail | null {
  const [detail, setDetail] = useState(initial);
  const match = snapshot.matches.find((m) => m.id === matchId);
  const signature = match ? JSON.stringify([match, snapshot.scores[match.id]]) : "";
  const live = match !== undefined && isLive(match);
  const { serverNow } = snapshot;

  const seen = useRef(initial ? signature : null);
  const changedAt = useRef(-Infinity);
  const latest = useRef(initial);
  const busy = useRef(false);

  useEffect(() => {
    if (!signature) return;
    if (seen.current !== signature) {
      seen.current = signature;
      changedAt.current = Date.parse(serverNow) + SERVER_CACHE_MS;
    }
    const have = latest.current ? Date.parse(latest.current.serverNow) : -Infinity;
    if (busy.current || (latest.current && !live && have >= changedAt.current)) return;
    busy.current = true;
    fetch(`/api/match/${matchId}`, { signal: AbortSignal.timeout(TIMEOUT_MS) })
      .then(async (res) => {
        if (!res.ok) throw new Error(`Match data: ${res.status}`);
        const next = (await res.json()) as MatchDetail;
        // Caches can answer out of order.
        if (Date.parse(next.serverNow) < have) return;
        latest.current = next;
        setDetail(next);
      })
      .catch(() => {
        // The next poll tries again, and the snapshot already reports lost connections.
      })
      .finally(() => {
        busy.current = false;
      });
  }, [matchId, signature, live, serverNow]);

  return detail;
}
