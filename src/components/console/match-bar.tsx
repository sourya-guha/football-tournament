"use client";

import type { ReactNode } from "react";
import { cx, ScoreDigits, TeamName } from "@/components/ui";
import { matchClock, matchScore, stageOf } from "@/lib/tournament";
import type { Match } from "@/lib/types";
import { useServerNow, type MatchView } from "./provider";
import { PHASES } from "./words";

function Clock({ match, serverNow }: { match: Match; serverNow: string }) {
  const clock = matchClock(match, useServerNow(serverNow));
  return (
    <span role="timer" aria-label="Match clock" data-testid="clock" className={cx("figures text-3xl whitespace-nowrap", clock.isRunning ? "text-ink" : "text-muted")}>
      {clock.displayMinute}
    </span>
  );
}

/** Clock, score and whatever moves the match on. */
export function MatchBar({ view, children }: { view: MatchView; children: ReactNode }) {
  const { match, home, away, events, state } = view;
  const score = matchScore(match, events);
  const announced = match.status === "first_half" ? match.h1StoppageS : stageOf(match) === "second_half" ? match.h2StoppageS : 0;
  const kicks = match.status === "penalties" || score.shootoutHome + score.shootoutAway > 0;
  return (
    <section aria-label="Match" className="night flex shrink-0 flex-wrap items-start gap-x-6 gap-y-3 px-4 pt-1 pb-1 lg:px-5 lg:grid lg:grid-cols-[1fr_auto_1fr]">
      <div className="min-w-56">
        <p className="leading-5" data-testid="phase">
          <span className="font-semibold">{match.walkoverWinnerId !== null ? "Walkover" : PHASES[stageOf(match)]}</span>
          {announced > 0 && <span className="text-muted">, {announced / 60} min stoppage announced</span>}
        </p>
        {match.walkoverWinnerId === null && <Clock match={match} serverNow={state.serverNow} />}
      </div>
      <div data-testid="score" className="flex items-center gap-4 pt-1">
        <TeamName team={home} short reverse className="headline text-xl" shirtSize={32} />
        <ScoreDigits
          home={score.home}
          away={score.away}
          homeName={home?.name ?? "Home"}
          awayName={away?.name ?? "Away"}
          shootout={kicks ? { home: score.shootoutHome, away: score.shootoutAway } : null}
        />
        <TeamName team={away} short className="headline text-xl" shirtSize={32} />
      </div>
      <div className="flex flex-wrap items-start gap-2 lg:justify-end">{children}</div>
    </section>
  );
}
