import Link from "next/link";
import { countedEvents } from "@/lib/tournament/score";
import { playerStats } from "@/lib/tournament/stats";
import type { LineupEntry, Match, MatchEvent, Player, Team } from "@/lib/types";
import { cx } from "../ui/cx";
import { Icon } from "../ui/icons";
import { EVENT_LABELS, eventMinute, matchLabel } from "../ui/labels";
import { PlayerAvatar } from "../ui/player-avatar";
import { TeamName } from "../ui/team-name";
import { POSITIONS, inOrder, teamOf } from "./helpers";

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

  const played = stats && stats.appearances + stats.assists + others.reduce((n, [, v]) => n + v, 0) > 0;
  const headline: [string, number][] = stats
    ? [["Goals", stats.goals], ["Assists", stats.assists], ["Matches", stats.appearances], ["Minutes", stats.minutesPlayed]]
    : [];

  return (
    <>
      <header className="night page-bleed page-top py-6 md:py-10">
        <div className="flex items-end gap-4 md:gap-10">
          <PlayerAvatar player={player} size={128} className="rounded-card! md:h-75! md:w-60!" />
          <div className="min-w-0">
            {/* Without a photo the portrait already shows the number. */}
            <p className={cx("figures text-3xl", !player.photoUrl && "sr-only")}><span className="sr-only">Number </span>{player.jerseyNo}</p>
            <h1 className="headline text-[clamp(1.9375rem,7vw,4.5rem)] break-words">{player.name}</h1>
            <p className="mt-1 text-muted">{POSITIONS[player.position]}{player.batchYear !== null && `, batch of ${player.batchYear}`}</p>
            {team && <Link href={`/teams/${team.id}`} className="inline-flex min-h-tap items-center font-bold underline-offset-4 hover:underline"><TeamName team={team} /></Link>}
          </div>
        </div>
      </header>

      {!played ? (
        <p className="mt-6 text-muted">Hasn&apos;t played yet. Stats appear after the first match.</p>
      ) : (
        <div className="mt-6 grid gap-10 md:mt-10 md:grid-cols-2 md:gap-16">
          <section>
            <h2 className="sr-only">Tournament stats</h2>
            <dl className="grid grid-cols-4 gap-3">
              {headline.map(([label, value]) => (
                <div key={label} className="flex min-w-0 flex-col-reverse justify-end">
                  <dt className="text-muted">{label}</dt>
                  <dd className="figures text-3xl font-black">{value}</dd>
                </div>
              ))}
            </dl>
            <dl className="mt-6">
              {others.filter(([label, value]) => value > 0 || label === "Shots").map(([label, value]) => (
                <div key={label} className="flex min-h-tap items-center justify-between border-t border-line">
                  <dt>{label}</dt>
                  <dd className="figures text-xl">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
          {moments.length > 0 && (
            <section>
              <h2 className="headline mb-3 text-section">Moments</h2>
              <ul className="flex flex-col gap-4">
                {moments.map(({ match, own, opponent }) => (
                  <li key={match.id}>
                    <Link href={`/matches/${match.id}`} className="inline-flex min-h-tap items-center font-bold text-accent underline underline-offset-4">{matchLabel(match)}, v {opponent?.name ?? "to be decided"}</Link>
                    <ul className="flex flex-col gap-2">
                      {own.map((e) => {
                        const assist = e.playerId !== player.id;
                        const kick = e.type === "shootout_scored" || e.type === "shootout_missed";
                        return (
                          <li key={e.id} className="flex items-center gap-3">
                            <Icon name={e.type} size={22} className={!assist && (e.type === "goal" || e.type === "penalty_goal") ? "text-accent" : "text-muted"} />
                            <span>{assist ? "Assist" : EVENT_LABELS[e.type]}</span>
                            {!kick && <span className="figures text-lg">{eventMinute(e, match.halfLengthS)}</span>}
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
      )}
    </>
  );
}
