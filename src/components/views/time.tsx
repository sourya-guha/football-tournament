"use client";

import type { Match } from "@/lib/types";
import { matchClock } from "@/lib/tournament/clock";
import { cx } from "../ui/cx";
import { StatusMessage } from "../ui/status-message";
import { ageText } from "./helpers";
import { useServerNow, type ServerTime } from "./use-server-now";

/** The running clock. Hidden from screen readers, which hear phases and goals instead. */
export function MatchClockText({ match, time, className }: { match: Match; time: ServerTime; className?: string }) {
  const start = match.goldenStartedAt ?? (match.status === "second_half" ? match.h2StartedAt : match.h1StartedAt);
  const clock = matchClock(match, useServerNow(time, 1000, start ? Date.parse(start) : 0));
  if (!clock.isRunning) return null;
  const added = Math.round(clock.stoppageAnnouncedS / 60);
  return (
    <span aria-hidden data-testid="match-clock" className={cx("flex items-baseline gap-2 whitespace-nowrap", className)}>
      {added > 0 && <span className="text-sm text-muted">+{added} min</span>}
      <span className="figures text-xl">{clock.displayMinute}</span>
    </span>
  );
}

/** Show while the latest refreshes have failed. */
export function StaleNotice({ time, what = "score", className }: { time: ServerTime; what?: string; className?: string }) {
  const age = useServerNow(time, 15_000) - Date.parse(time.serverNow);
  return (
    <StatusMessage tone="error" className={className}>
      {/* The age is left out of the announcement so that it is not read again every minute. */}
      <span className="sr-only">Can&apos;t reach the server. Showing the last {what} we have.</span>
      <span aria-hidden>
        Can&apos;t reach the server. Showing the {what} from {ageText(age)}.
      </span>
    </StatusMessage>
  );
}
