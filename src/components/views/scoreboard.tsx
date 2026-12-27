import Link from "next/link";
import type { Match, Team } from "@/lib/types";
import { GoalMoment, type Goal } from "../motion";
import type { RailEvent } from "../rail/layout";
import { cx } from "../ui/cx";
import { Icon } from "../ui/icons";
import { eventMinute, formatKickoff, matchLabel } from "../ui/labels";
import { LiveBadge } from "../ui/live-badge";
import { ScoreDigits } from "../ui/score-digits";
import { TeamName } from "../ui/team-name";
import { isLive, shootoutOf, type Score } from "./helpers";
import { MatchClockText } from "./time";
import type { ServerTime } from "./use-server-now";

export const PHASES: Record<Match["status"], string> = {
  scheduled: "Not started",
  first_half: "First half",
  half_time: "Half time",
  second_half: "Second half",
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

/** Status, teams and score. Before kickoff the time stands where the score will be. */
export function Scoreboard({
  match, home, away, homePlaceholder, awayPlaceholder, score, expectedAt, time, goals, linkTeams = false,
}: Sides & {
  match: Match;
  score: Score | undefined;
  expectedAt: string;
  time: ServerTime;
  /** From useGoals. A new goal rolls the score over and names the scorer below it. */
  goals?: GoalFeed;
  linkTeams?: boolean;
}) {
  const live = isLive(match);
  const scheduled = match.status === "scheduled";
  const kickoff = formatKickoff(expectedAt);
  const planned = formatKickoff(match.plannedAt);
  const name = (team: Team | null, placeholder: string | undefined, reverse: boolean, className: string) => {
    const label = <TeamName team={team} placeholder={placeholder} reverse={reverse} shirtSize={28} />;
    return linkTeams && team ? (
      <Link href={`/teams/${team.id}`} className={cx("inline-flex min-h-tap items-center underline-offset-4 hover:underline", className)}>{label}</Link>
    ) : (
      <span className={cx("inline-flex min-h-tap items-center", className)}>{label}</span>
    );
  };

  return (
    <div data-scoreboard={match.id} className={cx("relative", live && "mb-10 md:mb-16")}>
      <div className="flex min-h-8 items-baseline justify-between gap-3">
        <span className="flex flex-wrap items-baseline gap-x-3">
          {live ? <LiveBadge phase={PHASES[match.status].toLowerCase()} /> : null}
          <span className={live ? "text-sm text-dust" : ""}>
            {matchLabel(match)}
            {match.status === "finished" && <span className="text-dust">, {match.walkoverWinnerId !== null ? "walkover" : "full time"}</span>}
          </span>
        </span>
        {live && <MatchClockText match={match} time={time} />}
      </div>
      <div className="mt-2 grid grid-cols-2 items-center gap-x-4 gap-y-3 font-display text-lg font-semibold md:mt-6 md:grid-cols-[1fr_auto_1fr] md:gap-x-10 md:text-2xl">
        {name(home, homePlaceholder, false, "justify-self-start md:hidden")}
        {name(away, awayPlaceholder, true, "justify-self-end md:hidden")}
        {name(home, homePlaceholder, true, "justify-self-end max-md:hidden")}
        <div className="col-span-2 justify-self-center font-sans font-normal md:col-span-1">
          {scheduled ? (
            <span className="flex flex-col items-center">
              <span className="text-base text-dust">{kickoff === planned ? "Kickoff" : "Kickoff about"}</span>
              <span className="figures text-score text-gold-light">{kickoff}</span>
              {kickoff !== planned && <span className="text-base text-dust">was {planned}</span>}
            </span>
          ) : (
            <GoalMoment goal={goals?.goal ?? null} onDone={goals?.onDone}>
              <ScoreDigits
                size="hero" home={score?.home ?? 0} away={score?.away ?? 0} shootout={shootoutOf(score)}
                homeName={home?.name ?? "Home"} awayName={away?.name ?? "Away"}
              />
            </GoalMoment>
          )}
        </div>
        {name(away, awayPlaceholder, false, "justify-self-start max-md:hidden")}
      </div>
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
                      name={k.type} size={28} className={k.type === "shootout_scored" ? "text-win" : "text-loss"}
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
      const minute = eventMinute(e, match.halfLengthS) + (own && e.playerName ? " own goal" : e.type === "penalty_goal" ? " pen" : "");
      const key = e.playerId ?? name;
      const line = byPlayer.get(key) ?? { name, id: e.playerName ? e.playerId : null, minutes: [] };
      byPlayer.set(key, { ...line, minutes: [...line.minutes, minute] });
    }
    return [...byPlayer].map(([key, { name, id, minutes }]) => (
      <li key={key}>
        {id ? <Link href={`/players/${id}`} className="inline-block py-1 underline-offset-4 hover:underline">{name}</Link> : name} <span className="text-dust">{minutes.join(", ")}</span>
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
