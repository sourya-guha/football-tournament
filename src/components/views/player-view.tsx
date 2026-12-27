import Link from "next/link";
import { countedEvents } from "@/lib/tournament/score";
import { playerStats } from "@/lib/tournament/stats";
import type { LineupEntry, Match, MatchEvent, Player, Team } from "@/lib/types";
import { cx } from "../ui/cx";
import { Icon } from "../ui/icons";
import { EVENT_LABELS, eventMinute, matchLabel } from "../ui/labels";
import { PlayerAvatar } from "../ui/player-avatar";
import { TeamName } from "../ui/team-name";
import { POSITIONS, inOrder, plural, teamOf } from "./helpers";

type Props = {
  player: Player;
  teams: Team[];
  matches: Match[];
  /** Every event and line-up of the tournament; the player's own are picked out here. */
  events: MatchEvent[];
  lineups: LineupEntry[];
  serverNow: string;
};

const MOMENTS = new Set<MatchEvent["type"]>(["goal", "penalty_goal", "own_goal", "penalty_miss", "yellow", "red", "shootout_scored", "shootout_missed"]);

/** One player. Goes in a PageShell without a title. */
export function PlayerView({ player, teams, matches, events, lineups, serverNow }: Props) {
  const team = teamOf(teams, player.teamId);
  const stats = playerStats(events, matches, lineups, Date.parse(serverNow)).find((s) => s.playerId === player.id);
  const moments = inOrder(matches).flatMap((match) => {
    const own = countedEvents(match, events)
      .filter((e) => (e.playerId === player.id && MOMENTS.has(e.type)) || (e.type === "goal" && e.relatedPlayerId === player.id))
      .sort((a, b) => a.half - b.half || a.clockMs - b.clockMs);
    if (own.length === 0) return [];
    return [{ match, own, opponent: teamOf(teams, match.homeTeamId === player.teamId ? match.awayTeamId : match.homeTeamId) }];
  });
  const others: [string, number][] = stats
    ? [
        ["Shots", stats.shots], ["Shots on target", stats.shotsOnTarget], ["Saves", stats.saves], ["Fouls", stats.fouls],
        ["Yellow cards", stats.yellows], ["Red cards", stats.reds],
      ]
    : [];

  return (
    <div className="md:grid md:grid-cols-[18rem_1fr] md:gap-16">
      <div className="flex items-end gap-4 md:block">
        <PlayerAvatar player={player} size={144} className="md:h-90! md:w-72!" />
        <div className="min-w-0 md:mt-4">
          {/* Without a photo the portrait already shows the number. */}
          <p className={cx("figures text-3xl", !player.photoUrl && "sr-only")}><span className="sr-only">Number </span>{player.jerseyNo}</p>
          <p>{POSITIONS[player.position]}</p>
          {player.batchYear !== null && <p className="text-dust">Batch of {player.batchYear}</p>}
        </div>
      </div>
      <div className="mt-4 md:mt-0">
        <h1 className="font-display text-3xl leading-none font-bold break-words">{player.name}</h1>
        {team && <Link href={`/teams/${team.id}`} className="mt-1 inline-flex min-h-tap items-center underline-offset-4 hover:underline"><TeamName team={team} /></Link>}

        {!stats || stats.appearances + others.reduce((n, [, v]) => n + v, 0) + stats.assists === 0 ? (
          <p className="mt-4 text-dust">Hasn&apos;t played yet. Stats appear after the first match.</p>
        ) : (
          <section className="mt-4">
            <h2 className="sr-only">Tournament stats</h2>
            <dl className="flex gap-10">
              {([["Goals", stats.goals], ["Assists", stats.assists]] as const).map(([label, value]) => (
                <div key={label} className="flex flex-col-reverse">
                  <dt className="text-dust">{label}</dt>
                  <dd className="figures text-3xl">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3">{plural(stats.appearances, "match", "matches")}, {plural(stats.minutesPlayed, "minute")} on the pitch</p>
            <dl className="mt-4 max-w-md">
              {others.filter(([label, value]) => value > 0 || label === "Shots").map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between border-t border-dust/25 py-2">
                  <dt>{label}</dt>
                  <dd className="figures text-lg">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        {moments.length > 0 && (
          <section className="mt-10">
            <h2 className="mb-3 font-display text-xl font-semibold">Moments</h2>
            <ul className="flex flex-col gap-4">
              {moments.map(({ match, own, opponent }) => (
                <li key={match.id}>
                  <Link href={`/matches/${match.id}`} className="inline-flex min-h-tap items-center text-dust underline-offset-4 hover:underline">{matchLabel(match)}, v {opponent?.name ?? "to be decided"}</Link>
                  <ul className="flex flex-col gap-2">
                    {own.map((e) => {
                      const assist = e.playerId !== player.id;
                      const kick = e.type === "shootout_scored" || e.type === "shootout_missed";
                      return (
                        <li key={e.id} className="flex items-center gap-3">
                          <Icon name={e.type} size={22} className={assist ? "text-dust" : e.type === "goal" || e.type === "penalty_goal" ? "text-gold" : "text-dust"} />
                          <span>{assist ? "Assist" : EVENT_LABELS[e.type]}</span>
                          {!kick && <span className="figures text-dust">{eventMinute(e, match.halfLengthS)}</span>}
                        </li>
                      );
                    })}
                  </ul>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
