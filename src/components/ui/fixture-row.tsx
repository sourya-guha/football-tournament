import Link from "next/link";
import type { Match, Team } from "@/lib/types";
import { MatchRail } from "../rail/match-rail";
import type { Elapsed, RailEvent } from "../rail/layout";
import { cx } from "./cx";
import { formatKickoff, matchLabel } from "./labels";
import { LiveBadge } from "./live-badge";
import { TeamName } from "./team-name";

type Score = { home: number; away: number; shootoutHome: number; shootoutAway: number };

const PHASES: Partial<Record<Match["status"], string>> = {
  first_half: "first half",
  half_time: "half time",
  second_half: "second half",
  penalties: "penalties",
};

/** One match in the day's list: kickoff on the left, teams stacked, goals on the right. Links to the match page. */
export function FixtureRow({
  match,
  home,
  away,
  homePlaceholder,
  awayPlaceholder,
  expectedAt,
  score,
  events = [],
  elapsed = null,
}: {
  match: Match;
  home: Team | null;
  away: Team | null;
  /** Shown until the team is known, such as "1st place". */
  homePlaceholder?: string;
  awayPlaceholder?: string;
  expectedAt: string;
  score?: Score | null;
  /** Only needed for the live match, to draw its progress line. */
  events?: RailEvent[];
  elapsed?: Elapsed;
}) {
  const phase = PHASES[match.status];
  const started = match.status !== "scheduled";
  const time = formatKickoff(expectedAt);
  const planned = formatKickoff(match.plannedAt);
  const shootout = score && score.shootoutHome + score.shootoutAway > 0;
  const lead = !score || match.status !== "finished" ? 0 : score.home - score.away || score.shootoutHome - score.shootoutAway;

  const side = (team: Team | null, placeholder: string | undefined, goals: number | undefined, kicks: number | undefined, lost: boolean) => (
    <span className={cx("flex items-center justify-between gap-3", lost && "text-dust")}>
      <TeamName team={team} placeholder={placeholder} className="font-semibold" />
      {started && goals !== undefined && (
        <span className="flex shrink-0 items-baseline gap-2">
          {shootout && (
            <span className="figures text-sm text-dust">
              <span className="sr-only">penalties </span>({kicks})
            </span>
          )}
          <span className={cx("figures text-xl", !lost && "text-gold-light")}>{goals}</span>
        </span>
      )}
    </span>
  );

  return (
    <Link
      href={`/matches/${match.id}`}
      className={cx(
        "grid grid-cols-[4rem_1fr] gap-x-3 px-4 py-3 -outline-offset-2 transition-colors hover:bg-cloth-raised md:grid-cols-[6rem_1fr] md:px-6",
        phase && "bg-cloth",
      )}
    >
      <span className={cx("figures text-lg", started && !phase && "text-dust")}>
        {!started && time !== planned && <span className="block font-sans text-sm font-normal text-dust">About</span>}
        {time}
      </span>
      <span className="flex min-w-0 flex-col gap-1">
        <span className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm text-dust">
          <span>
            {matchLabel(match)}
            {!started && time !== planned && `, was ${planned}`}
          </span>
          {phase && <LiveBadge phase={phase} />}
          {match.status === "finished" && <span>{match.walkoverWinnerId !== null ? "Walkover" : shootout ? "Penalties" : "Full time"}</span>}
        </span>
        {side(home, homePlaceholder, score?.home, score?.shootoutHome, lead < 0)}
        {side(away, awayPlaceholder, score?.away, score?.shootoutAway, lead > 0)}
        {phase && <MatchRail size="line" match={match} home={home} away={away} events={events} elapsed={elapsed} className="mt-1" />}
      </span>
    </Link>
  );
}
