"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { matchClock } from "@/lib/tournament/clock";
import { countedEvents, matchScore } from "@/lib/tournament/score";
import { playerStats, teamStats, type PlayerStats, type TeamStats } from "@/lib/tournament/stats";
import type { LineupEntry, Match, MatchEvent, OpenedGamble, Player, Team } from "@/lib/types";
import { EventList } from "../rail/event-list";
import { MatchRail } from "../rail/match-rail";
import { Stadium } from "../shell/stadium";
import { EmptyState } from "../ui/empty-state";
import { Icon } from "../ui/icons";
import { Tabs, type Tab } from "../ui/tabs";
import { teamPaint } from "../ui/team-colours";
import { TeamName } from "../ui/team-name";
import { isLive, plural, withNames, type MatchTab } from "./helpers";
import { LineupPitch } from "./lineup-pitch";
import { ManOfTheMatch } from "./man-of-the-match";
import { Scoreboard, Scorers, ShootoutKicks, type GoalFeed, type Sides } from "./scoreboard";
import { StaleNotice } from "./time";
import { useServerNow } from "./use-server-now";

type Props = Sides & {
  match: Match;
  expectedAt: string;
  /** This match's events. Names are looked up in `players`. */
  events: MatchEvent[];
  lineups: LineupEntry[];
  /** Both squads, including removed players so that old events keep their names. */
  players: Player[];
  /** Opened ones only. */
  gambles: OpenedGamble[];
  serverNow: string;
  offsetMs?: number;
  stale?: boolean;
  /** From `?tab=`. */
  tab?: MatchTab;
  goals?: GoalFeed;
  gambleReveal?: ReactNode;
};

/** One match. Goes in a PageShell without a title. */
export function MatchView({ match, expectedAt, events: rawEvents, lineups: allLineups, players, gambles, serverNow, offsetMs, stale = false, tab, goals, gambleReveal, ...sides }: Props) {
  const time = { serverNow, offsetMs };
  const nowMs = useServerNow(time, 5000);
  const { home, away } = sides;
  const events = withNames(rawEvents.filter((e) => e.matchId === match.id), players);
  const lineups = allLineups.filter((l) => l.matchId === match.id);
  const clock = matchClock(match, nowMs);
  const scheduled = match.status === "scheduled";
  const walkover = match.walkoverWinnerId !== null;
  const winner = walkover ? [home, away].find((t) => t?.id === match.walkoverWinnerId) : null;

  const pitch = <LineupPitch match={match} home={home} away={away} homePlaceholder={sides.homePlaceholder} awayPlaceholder={sides.awayPlaceholder} lineups={lineups} players={players} events={events} />;
  const tabs: Tab[] = [
    { id: "events", label: "Events", content: <div className="mx-auto max-w-[45rem]"><EventList match={match} home={home} away={away} events={events} gambles={gambles} newestFirst={isLive(match)} /></div> },
    { id: "lineups", label: "Line-ups", content: pitch },
    { id: "stats", label: "Stats", content: <TeamStatsPanel match={match} events={events} home={home} away={away} nowMs={isLive(match) ? nowMs : undefined} /> },
    { id: "players", label: "Players", content: <PlayerStatsPanel match={match} events={events} lineups={lineups} players={players} home={home} away={away} nowMs={nowMs} /> },
  ];

  return (
    <>
      {stale && <StaleNotice time={time} className="mb-4" />}
      <h1 className="sr-only">{home?.name ?? sides.homePlaceholder ?? "To be decided"} v {away?.name ?? sides.awayPlaceholder ?? "To be decided"}</h1>
      <Stadium first={!stale} className="pt-4 pb-6 md:pt-6 md:pb-10">
        <Scoreboard match={match} {...sides} score={matchScore(match, events)} expectedAt={expectedAt} time={time} goals={goals} linkTeams />
        {gambleReveal}
        {!walkover && (
          <>
            <div className="mt-4 empty:hidden md:mx-auto md:max-w-xl"><ShootoutKicks {...sides} events={events} /></div>
            {!scheduled && (
              <MatchRail
                match={match} home={home} away={away} events={events} gambles={gambles}
                elapsed={clock.isRunning ? { half: clock.half, ms: clock.elapsedMs } : null} className="mx-auto mt-4 max-w-[62.5rem]"
              />
            )}
          </>
        )}
      </Stadium>
      <ManOfTheMatch match={match} className="mt-6 md:mt-10" />
      {walkover ? (
        <p className="mt-6 max-w-prose md:mx-auto md:mt-10 md:text-center">{winner?.name ?? "One team"} were awarded this match 3{"\u2013"}0. Walkovers don&apos;t count towards player stats.</p>
      ) : (
        <>
          <Scorers match={match} {...sides} events={events} className="mt-6 md:mt-10" />
          {scheduled && match.stage !== "group" && <p className="mt-6 text-muted md:text-center">If it is level at full time, a 2-minute Golden Period follows, and then penalties.</p>}
          <div className="mt-6 md:mt-10">
            {scheduled ? (
              <section>
                <h2 className="headline mb-4 text-section">Line-ups</h2>
                {pitch}
              </section>
            ) : (
              <div className="[&_[role=tablist]]:-mx-4 [&_[role=tablist]]:[justify-content:safe_center] md:[&_[role=tablist]]:mx-auto"><Tabs label="Match details" tabs={tabs} initial={tab} /></div>
            )}
          </div>
        </>
      )}
    </>
  );
}

type PanelProps = { match: Match; events: ReturnType<typeof withNames>; home: Team | null; away: Team | null };

const BARS: [keyof TeamStats, string][] = [
  ["shots", "Shots"], ["shotsOnTarget", "Shots on target"], ["saves", "Saves"], ["corners", "Corners"],
  ["fouls", "Fouls"], ["offsides", "Offsides"], ["yellows", "Yellow cards"], ["reds", "Red cards"],
];

function TeamStatsPanel({ match, events, home, away, nowMs }: PanelProps & { nowMs?: number }) {
  if (countedEvents(match, events).length === 0) return <EmptyState title="No stats yet">They build up as the match is played.</EmptyState>;
  const stats = teamStats(match, events, nowMs);
  return (
    <div className="mx-auto flex max-w-[45rem] flex-col gap-4">
      <div className="flex justify-between gap-6 font-bold">
        <TeamName team={home} />
        <TeamName team={away} reverse />
      </div>
      {stats.home.possessionPct !== null && <Bar label="Possession" home={home} away={away} values={[stats.home.possessionPct, stats.away.possessionPct ?? 0]} unit="%" />}
      {BARS.map(([key, label]) => <Bar key={key} label={label} home={home} away={away} values={[stats.home[key] ?? 0, stats.away[key] ?? 0]} />)}
    </div>
  );
}

/** One line of the comparison: a bar shared between the two teams, each part in its team's colour. */
function Bar({ label, home, away, values: [h, a], unit = "" }: { label: string; home: Team | null; away: Team | null; values: [number, number]; unit?: string }) {
  const number = (team: Team | null, value: number, column: string) => (
    <dd className={`figures row-start-2 text-xl ${column}`}><span className="sr-only">{team?.name ?? "To be decided"} </span>{value}{unit}</dd>
  );
  const part = (team: Team | null, value: number) =>
    value > 0 && <span className="bg-team inset-ring-1 inset-ring-navy/35" style={{ ...teamPaint(team).style, flexGrow: value, flexBasis: 0 }} />;
  return (
    <div className="grid grid-cols-[3.5rem_1fr_3.5rem] items-center gap-x-2.5 text-center">
      <dl className="contents">
        <dt className="col-span-full font-bold">{label}</dt>
        {number(home, h, "col-start-1")}
        {number(away, a, "col-start-3")}
      </dl>
      <div aria-hidden className={`col-start-2 row-start-2 flex h-3.5 gap-1 ${h + a === 0 ? "bg-raised" : ""}`}>{part(home, h)}{part(away, a)}</div>
    </div>
  );
}

const COLUMNS: { short: string; full: string; value: (s: PlayerStats) => number }[] = [
  { short: "Min", full: "Minutes played", value: (s) => s.minutesPlayed },
  { short: "G", full: "Goals", value: (s) => s.goals },
  { short: "A", full: "Assists", value: (s) => s.assists },
  { short: "Sh", full: "Shots", value: (s) => s.shots },
  { short: "Sv", full: "Saves", value: (s) => s.saves },
  { short: "F", full: "Fouls", value: (s) => s.fouls },
];

function PlayerStatsPanel({ match, events, lineups, players, home, away, nowMs }: PanelProps & { lineups: LineupEntry[]; players: Player[]; nowMs: number }) {
  const byId = new Map(players.map((p) => [p.id, p]));
  const all = playerStats(events, [match], lineups, nowMs);
  if (all.length === 0) return <EmptyState title="No player stats yet">They need a line-up, or an event with a player&apos;s name on it.</EmptyState>;
  return (
    <div className="grid gap-10 lg:grid-cols-2">
      {[home, away].map((team) => {
        if (!team) return null;
        const rows = all
          .filter((s) => s.teamId === team.id)
          .map((s) => ({ s, player: byId.get(s.playerId) }))
          .sort((a, b) => b.s.appearances - a.s.appearances || b.s.goals - a.s.goals || b.s.minutesPlayed - a.s.minutesPlayed || (a.player?.jerseyNo ?? 99) - (b.player?.jerseyNo ?? 99));
        return (
          <section key={team.id}>
            <h3 className="mb-2 font-bold"><TeamName team={team} /></h3>
            {rows.length === 0 ? (
              <p className="text-muted">No line-up was recorded.</p>
            ) : (
              <table className="w-full table-fixed border-collapse">
                <caption className="sr-only">{team.name} player stats</caption>
                <thead>
                  <tr className="text-sm text-muted">
                    <th scope="col" className="py-1 text-left font-normal">Player</th>
                    {COLUMNS.map((c) => <th key={c.short} scope="col" className="w-8 py-1 text-right font-normal md:w-12"><abbr title={c.full} className="no-underline">{c.short}</abbr></th>)}
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ s, player }) => (
                    <tr key={s.playerId} className="border-t border-line">
                      <th scope="row" className="py-2 pr-1 text-left font-normal">
                        <span className="flex items-center gap-2">
                          <span className="figures w-5 shrink-0 text-right text-muted">{player?.jerseyNo}</span>
                          <span className="min-w-0 break-words">{player ? <Link href={`/players/${player.id}`} className="underline-offset-4 hover:underline">{player.name}</Link> : "Unknown player"}</span>
                          <Cards yellows={s.yellows} reds={s.reds} />
                        </span>
                      </th>
                      {COLUMNS.map((c) => {
                        const value = c.value(s);
                        return <td key={c.short} className={`figures text-right text-lg ${value === 0 ? "text-muted" : ""}`}>{value}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        );
      })}
    </div>
  );
}

export function Cards({ yellows, reds }: { yellows: number; reds: number }) {
  if (yellows + reds === 0) return null;
  return (
    <span className="flex shrink-0 items-center">
      {yellows > 0 && <Icon name="yellow" size={16} title={plural(yellows, "yellow card")} />}
      {yellows > 1 && <span aria-hidden className="text-sm">{yellows}</span>}
      {reds > 0 && <Icon name="red" size={16} title={plural(reds, "red card")} />}
    </span>
  );
}
