"use client";

import { useEffect, useReducer, useRef, useState } from "react";
import type { MatchDetail } from "@/lib/match-detail";
import { isLive } from "../views/helpers";
import type { VersionedSnapshot } from "./poller";

const TIMEOUT_MS = 8000;
/** Servers may answer from data this old. */
const SERVER_CACHE_MS = 1000;
/** While streaming, the next snapshot can be a minute away, so an answer from before the change is asked for again. */
const ASK_AGAIN_MS = 2000;
const AFTER_FAILURE_MS = 5000;

/**
 * Keeps one match's events, line-ups and squads in step with the snapshot. Asks again with every new
 * snapshot while the match is live, and after any change until the answer is newer than that change. Null: do nothing.
 */
export function useMatchDetail(matchId: number | null, snapshot: VersionedSnapshot, initial: MatchDetail | null = null): MatchDetail | null {
  const [detail, setDetail] = useState(initial);
  const match = snapshot.matches.find((m) => m.id === matchId);
  const live = match !== undefined && isLive(match);
  // Line-ups can change without the match or its score changing, so while it is live any change counts.
  const signature = match ? JSON.stringify([match, snapshot.scores[match.id], live ? snapshot.version : null]) : "";
  const { serverNow, version } = snapshot;
  /** The newest version on screen elsewhere, which this has to catch up with. */
  const wanted = useRef(version);

  const seen = useRef(initial ? signature : null);
  const changedAt = useRef(-Infinity);
  const latest = useRef(initial);
  const busy = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [again, askAgain] = useReducer((n: number) => n + 1, 0);
  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    wanted.current = version;
    if (!signature) return;
    if (seen.current !== signature) {
      seen.current = signature;
      changedAt.current = Date.parse(serverNow) + SERVER_CACHE_MS;
    }
    const have = latest.current ? Date.parse(latest.current.serverNow) : -Infinity;
    if (busy.current || (latest.current && !live && have >= changedAt.current)) return;
    busy.current = true;
    clearTimeout(timer.current);
    let failed = false;
    // With a version the answer can't be from before the change.
    fetch(`/api/match/${matchId}${version ? `?v=${version}` : ""}`, { signal: AbortSignal.timeout(TIMEOUT_MS) })
      .then(async (res) => {
        if (!res.ok) throw new Error(`Match data: ${res.status}`);
        const next = (await res.json()) as MatchDetail;
        // Caches can answer out of order.
        if (Date.parse(next.serverNow) < have) return;
        latest.current = next;
        setDetail(next);
      })
      .catch(() => {
        failed = true; // the snapshot already reports lost connections
      })
      .finally(() => {
        busy.current = false;
        const got = latest.current?.version;
        const known = got !== undefined && wanted.current !== undefined;
        const upToDate = known ? got >= wanted.current! : latest.current !== null && Date.parse(latest.current.serverNow) >= changedAt.current;
        // A hidden page waits for the snapshot it gets on return.
        if (upToDate || document.visibilityState !== "visible") return;
        timer.current = setTimeout(askAgain, failed ? AFTER_FAILURE_MS : known ? 0 : ASK_AGAIN_MS);
      });
  }, [matchId, signature, live, serverNow, version, again]);

  return detail;
}
