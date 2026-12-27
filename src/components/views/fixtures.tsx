import type { RailEvent } from "../rail/layout";
import { matchClock } from "@/lib/tournament/clock";
import type { Match } from "@/lib/types";
import { FixtureRow } from "../ui/fixture-row";
import { expectedAt, sidesOf, type DayData } from "./helpers";

/** A FixtureRow filled in from the snapshot. */
export function DayFixture({ match, day, events, nowMs }: { match: Match; day: DayData; events?: RailEvent[]; nowMs: number }) {
  const clock = matchClock(match, nowMs);
  return (
    <FixtureRow
      match={match}
      {...sidesOf(match, day)}
      expectedAt={expectedAt(match, day.schedule)}
      score={day.scores[match.id]}
      events={events}
      elapsed={clock.isRunning ? { half: clock.half, ms: clock.elapsedMs } : null}
    />
  );
}
