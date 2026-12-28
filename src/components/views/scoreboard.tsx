import Link from "next/link";
import type { Match, Team } from "@/lib/types";
import { GoalMoment, type Goal } from "../motion";
import type { RailEvent } from "../rail/layout";
import { cx } from "../ui/cx";
import { Icon } from "../ui/icons";
import { stageOf, type MatchStage } from "@/lib/tournament/clock";
import { eventMinute, formatKickoff, matchLabel } from "../ui/labels";
import { LiveBadge } from "../ui/live-badge";
import { teamPaint } from "../ui/team-colours";
import { SHIRT_PATH, TeamName } from "../ui/team-name";
import { isLive, shootoutOf, type Score } from "./helpers";
import styles from "./scoreboard.module.css";
import { MatchClockText } from "./time";
import type { ServerTime } from "./use-server-now";

export const PHASES: Record<MatchStage, string> = {
  scheduled: "Not started",
  first_half: "First half",
  half_time: "Half time",
  second_half: "Second half",
  golden_wait: "Golden Period next",
  golden: "Golden Period",
  penalties: "Penalties",
  finished: "Full time",
};

export interface Sides {
  home: Team | null;
  away: Team | null;
  homePlaceholder?: string;
  awayPlaceholder?: string;
}

export type GoalFeed = { goal: Goal | null; onDone: () => void };

/**
 * Two slabs of team colour meeting on a slant, with the state above and the biggest numbers on the page.
 * Before kickoff the time stands where the slabs meet. Belongs on a `Stadium`, but is readable on white too.
 */
export function Scoreboard({
  match, home, away, homePlaceholder = "To be decided", awayPlaceholder = "To be decided", score, expectedAt, time, goals, linkTeams = false,
}: Sides & {
  match: Match;
  score: Score | undefined;
  expectedAt: string;
  time: ServerTime;
  /** From useGoals. A new goal flips the number in, sends light across that half and names the scorer. */
  goals?: GoalFeed;
  linkTeams?: boolean;
}) {
  const live = isLive(match);
  const scheduled = match.status === "scheduled";
  const kickoff = formatKickoff(expectedAt);
  const planned = formatKickoff(match.plannedAt);
  const shootout = shootoutOf(score);
  const names = { home: home?.name ?? homePlaceholder, away: away?.name ?? awayPlaceholder };

  const half = (side: "home" | "away", team: Team | null) => {
    const paint = teamPaint(team, side === "home" ? "#1657e0" : "#0d2659");
    const right = side === "away";
    const name = "headline min-w-0 text-[clamp(1.25rem,5.4vw,2.375rem)] leading-none break-words";
    return (
      <div className={cx(styles.half, styles[side], paint.pale && styles.pale)} style={paint.style}>
        <svg aria-hidden viewBox="0 0 32 32" className={styles.mark}><path d={SHIRT_PATH} fill="currentColor" /></svg>
        <span data-sweep={side} aria-hidden className={styles.sweep} />
        {linkTeams && team ? (
          <Link href={`/teams/${team.id}`} className={cx(name, "relative -my-2 py-2 underline-offset-4 outline-current hover:underline")}>{names[side]}</Link>
        ) : (
          <span className={cx(name, "relative")}>{names[side]}</span>
        )}
        {!scheduled && (
          <span aria-hidden className={cx("figures relative text-score font-black", right && "self-end")}>
            <span data-side={side} className="inline-block">{score?.[side] ?? 0}</span>
          </span>
        )}
      </div>
    );
  };

  return (
    <div data-scoreboard={match.id} className="mx-auto w-full max-w-[62.5rem]">
      <div className="flex min-h-8 flex-wrap items-center justify-center gap-x-2.5 font-bold">
        {live && <LiveBadge phase={PHASES[stageOf(match)]} />}
        {live && <MatchClockText match={match} time={time} />}
        <span className={live ? "max-md:sr-only" : ""}>
          {matchLabel(match)}
          {match.status === "finished" && <span>, {match.walkoverWinnerId !== null ? "walkover" : "full time"}</span>}
        </span>
      </div>
      <GoalMoment goal={goals?.goal ?? null} onDone={goals?.onDone} className="mt-2.5">
        {!scheduled && (
          <span className="sr-only">
            {names.home} {score?.home ?? 0}, {names.away} {score?.away ?? 0}
            {shootout && `. Penalties: ${shootout.home} to ${shootout.away}`}
          </span>
        )}
        <div className={styles.halves}>
          {half("home", home)}
          {half("away", away)}
        </div>
        {scheduled && (
          <p className="day absolute bottom-0 left-1/2 z-1 flex -translate-x-1/2 flex-col items-center rounded-t-card px-4 pt-2 pb-1">
            <span className="text-sm font-semibold text-muted">{kickoff === planned ? "Kickoff" : "Kickoff about"}</span>
            <span className="figures text-3xl leading-none">{kickoff}</span>
            {kickoff !== planned && <span className="text-sm font-semibold text-muted">was {planned}</span>}
          </p>
        )}
      </GoalMoment>
      {shootout && <p aria-hidden className="mt-2 text-center font-bold">{shootout.home}{"\u2013"}{shootout.away} on penalties</p>}
    </div>
  );
}

const KICKS = { shootout_scored: "scored", shootout_missed: "missed" } as const;

/** The shootout kick by kick, one row for each team. */
export function ShootoutKicks({ home, away, events }: Sides & { events: RailEvent[] }) {
  const kicks = events.filter((e) => !e.voided && e.type in KICKS).sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
  if (kicks.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      {[home, away].map(
        (team) =>
          team && (
            <div key={team.id} className="flex items-center justify-between gap-3">
              <TeamName team={team} short />
              <ol className="flex flex-wrap justify-end gap-1">
                {kicks.filter((k) => k.teamId === team.id).map((k) => (
                  <li key={k.id}>
                    <Icon
                      name={k.type} size={28} className={k.type === "shootout_scored" ? "text-good" : "text-bad"}
                      title={`${k.playerName ? `${k.playerName} ` : ""}${KICKS[k.type as keyof typeof KICKS]}`}
                    />
                  </li>
                ))}
              </ol>
            </div>
          ),
      )}
    </div>
  );
}

/** Who scored for each side, with minutes, under the score. */
export function Scorers({ match, home, away, events, className }: Sides & { match: Match; events: RailEvent[]; className?: string }) {
  const lines = (side: Team | null, other: Team | null) => {
    const byPlayer = new Map<string, { name: string; id: string | null; minutes: string[] }>();
    for (const e of [...events].sort((a, b) => a.half - b.half || a.clockMs - b.clockMs)) {
      if (e.voided) continue;
      const own = e.type === "own_goal";
      if (!own && e.type !== "goal" && e.type !== "penalty_goal") continue;
      if (e.teamId !== (own ? other?.id : side?.id)) continue;
      const name = e.playerName ?? (own ? "Own goal" : "Goal");
      const minute = eventMinute(e, match) + (own && e.playerName ? " own goal" : e.type === "penalty_goal" ? " pen" : "");
      const key = e.playerId ?? name;
      const line = byPlayer.get(key) ?? { name, id: e.playerName ? e.playerId : null, minutes: [] };
      byPlayer.set(key, { ...line, minutes: [...line.minutes, minute] });
    }
    return [...byPlayer].map(([key, { name, id, minutes }]) => (
      <li key={key}>
        {id ? <Link href={`/players/${id}`} className="inline-block py-1 underline-offset-4 hover:underline">{name}</Link> : name} <span className="text-muted">{minutes.join(", ")}</span>
      </li>
    ));
  };
  const [h, a] = [lines(home, away), lines(away, home)];
  if (h.length + a.length === 0) return null;
  return (
    <div className={cx("grid grid-cols-2 gap-4 md:gap-16", className)}>
      <ul aria-label={`Scorers for ${home?.name ?? "home"}`} className="min-w-0 break-words md:text-right">{h}</ul>
      <ul aria-label={`Scorers for ${away?.name ?? "away"}`} className="min-w-0 text-right break-words md:text-left">{a}</ul>
    </div>
  );
}
