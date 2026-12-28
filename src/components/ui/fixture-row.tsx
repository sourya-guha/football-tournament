import Link from "next/link";
import type { Match, Team } from "@/lib/types";
import { MatchRail } from "../rail/match-rail";
import type { Elapsed, RailEvent } from "../rail/layout";
import { cx } from "./cx";
import { stageOf, type MatchStage } from "@/lib/tournament/clock";
import { formatKickoff, matchLabel } from "./labels";
import { LiveBadge } from "./live-badge";
import { teamPaint } from "./team-colours";
import { TeamShirt } from "./team-name";

type Score = { home: number; away: number; shootoutHome: number; shootoutAway: number };

const PHASES: Partial<Record<MatchStage, string>> = {
  first_half: "first half",
  half_time: "half time",
  second_half: "second half",
  golden_wait: "Golden Period next",
  golden: "Golden Period",
  penalties: "penalties",
};

/** One match in a list: the two teams on either side of the time or score, each with its colour at the edge. Links to the match page. */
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
  const phase = PHASES[stageOf(match)];
  const started = match.status !== "scheduled";
  const time = formatKickoff(expectedAt);
  const planned = formatKickoff(match.plannedAt);
  const shootout = score && score.shootoutHome + score.shootoutAway > 0;
  const lead = !score || match.status !== "finished" ? 0 : score.home - score.away || score.shootoutHome - score.shootoutAway;

  const side = (which: "home" | "away", team: Team | null, placeholder: string | undefined, lost: boolean) => {
    const away = which === "away";
    return (
      <span data-fixture-side={which} className={cx("flex min-w-0 flex-col gap-1 leading-5 font-bold sm:items-center sm:gap-2", away ? "items-end text-right sm:flex-row-reverse" : "items-start sm:flex-row", lost && "text-muted")}>
        <TeamShirt team={team} size={30} />
        <span className={cx("max-w-full min-w-0 break-words", !team && "font-semibold text-muted")}>{team?.name ?? placeholder ?? "To be decided"}</span>
      </span>
    );
  };
  // White would vanish at the edge of a white card.
  const edge = (team: Team | null) => {
    const paint = teamPaint(team, "#1657e0");
    return paint.pale ? "var(--color-line)" : paint.colour;
  };

  return (
    <Link
      href={`/matches/${match.id}`}
      className={cx("day press block border-y border-line px-5 py-3 transition-colors hover:bg-surface", phase && "inset-ring-2 inset-ring-royal")}
      style={{ backgroundImage: `linear-gradient(90deg, ${edge(home)} 0 6px, transparent 6px calc(100% - 6px), ${edge(away)} calc(100% - 6px))` }}
    >
      <span className="grid min-h-16 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 md:gap-4">
        {side("home", home, homePlaceholder, lead < 0)}
        <span className="flex max-w-32 flex-col items-center text-center">
          {phase && <LiveBadge className="mb-1 text-base" />}
          {started && score ? (
            <span className="figures text-xl leading-tight">
              {score.home}{"\u2013"}{score.away}
            </span>
          ) : (
            <span className="figures text-xl leading-tight">
              {!started && time !== planned && <span className="mr-1 font-sans text-sm font-semibold text-muted">About</span>}
              {time}
            </span>
          )}
          {shootout && <span className="text-sm font-semibold">{score.shootoutHome}{"\u2013"}{score.shootoutAway} on penalties</span>}
          <span className="text-sm font-semibold text-muted">
            {matchLabel(match)}
            {!started && time !== planned && `, was ${planned}`}
          </span>
          {phase && <span className="text-sm text-muted">{phase.charAt(0).toUpperCase() + phase.slice(1)}</span>}
          {match.status === "finished" && !shootout && <span className="text-sm text-muted">{match.walkoverWinnerId !== null ? "Walkover" : "Full time"}</span>}
        </span>
        {side("away", away, awayPlaceholder, lead > 0)}
      </span>
      {phase && <MatchRail size="line" match={match} home={home} away={away} events={events} elapsed={elapsed} className="mt-1" />}
    </Link>
  );
}
