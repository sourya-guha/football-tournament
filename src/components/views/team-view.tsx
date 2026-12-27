import Link from "next/link";
import type { LiveSnapshot, Match, Player, Team } from "@/lib/types";
import { cx } from "../ui/cx";
import { EmptyState } from "../ui/empty-state";
import { formatKickoff, matchLabel } from "../ui/labels";
import { LiveBadge } from "../ui/live-badge";
import { PlayerAvatar } from "../ui/player-avatar";
import { TeamShirt } from "../ui/team-name";
import { POSITIONS, expectedAt, inOrder, isLive, knockoutSlots, ordinal, outcomeFor, plural, shootoutOf, sidesOf, type DayData, type Outcome } from "./helpers";

type Props = {
  team: Team;
  /** The current squad, without removed players. */
  players: Player[];
  data: DayData & Pick<LiveSnapshot, "standings" | "openedGambles">;
};

/** One team. Goes in a PageShell without a title. */
export function TeamView({ team, players, data }: Props) {
  const squad = players.filter((p) => p.teamId === team.id).sort((a, b) => a.jerseyNo - b.jerseyNo);
  const slots = knockoutSlots(data.matches, data.scores);
  const plays = (m: Match) => {
    const slot = slots.find((s) => s.matchId === m.id);
    return [m.homeTeamId, m.awayTeamId, slot?.homeTeamId, slot?.awayTeamId].includes(team.id);
  };
  const matches = inOrder(data.matches).filter(plays);
  const form = matches.flatMap((m) => outcomeFor(team.id, m, data.scores[m.id]) ?? []);
  const row = data.standings.find((s) => s.teamId === team.id);
  const gamble = data.openedGambles.find((g) => g.teamId === team.id);

  return (
    <>
      <header className="flex items-center gap-4 md:gap-6">
        <TeamShirt team={team} size={72} className="md:size-28" />
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold break-words md:text-3xl">{team.name}</h1>
          <p className="text-dust">Group {team.group}, captain {team.captainName}</p>
        </div>
      </header>

      {row && row.played > 0 && (
        <div className="mt-6 flex flex-wrap items-end gap-x-10 gap-y-3">
          <p><span className="figures text-3xl">{ordinal(row.position)}</span> <span className="text-dust">with {plural(row.points, "point")}</span></p>
          <div>
            <h2 className="mb-1 text-sm text-dust">Form, latest last</h2>
            <ul className="flex gap-1">
              {form.map((o, i) => <li key={i}><OutcomeMark outcome={o} /></li>)}
            </ul>
          </div>
        </div>
      )}
      {gamble && (
        <p className="mt-4 text-dust">
          {team.captainName} gambled on a {gamble.pick} in <Link href={`/matches/${gamble.matchId}`} className="text-ivory underline underline-offset-4">Match {gamble.matchId}</Link>.
        </p>
      )}

      <div className="mt-10 grid gap-10 lg:grid-cols-[3fr_2fr] lg:gap-16">
        <section>
          <h2 className="mb-4 font-display text-xl font-semibold">Squad{squad.length > 0 && <span className="font-sans text-base font-normal text-dust">, {plural(squad.length, "player")}</span>}</h2>
          {squad.length === 0 ? (
            <EmptyState title="No players yet">{team.captainName} hasn&apos;t added the squad.</EmptyState>
          ) : (
            <ul className="grid grid-cols-3 gap-x-3 gap-y-6 sm:grid-cols-4 md:grid-cols-5">
              {squad.map((p) => (
                <li key={p.id}>
                  <Link href={`/players/${p.id}`} className="group block">
                    <PlayerAvatar player={p} size={104} className="aspect-[4/5] h-auto! w-full!" />
                    <span className="mt-2 block leading-5 font-semibold break-words underline-offset-4 group-hover:underline">{p.name}</span>
                    <span className="block text-sm text-dust">{p.photoUrl && `${p.jerseyNo}, `}{POSITIONS[p.position]}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section>
          <h2 className="mb-2 font-display text-xl font-semibold">Matches</h2>
          {matches.length === 0 ? <p className="text-dust">No matches yet.</p> : (
            <ul>{matches.map((m) => <li key={m.id} className="border-t border-dust/25 first:border-t-0"><TeamMatch team={team} match={m} data={data} /></li>)}</ul>
          )}
        </section>
      </div>
    </>
  );
}

const MARKS: Record<Outcome, { word: string; className: string }> = {
  W: { word: "Won", className: "text-win" },
  D: { word: "Drew", className: "text-draw" },
  L: { word: "Lost", className: "text-loss" },
};

function OutcomeMark({ outcome }: { outcome: Outcome }) {
  const { word, className } = MARKS[outcome];
  return (
    <span className={cx("figures grid size-8 place-items-center rounded-control bg-cloth-raised text-lg leading-none", className)}>
      <span aria-hidden>{outcome}</span>
      <span className="sr-only">{word}</span>
    </span>
  );
}

/** A match from this team's side: its own score comes first. */
function TeamMatch({ team, match, data }: { team: Team; match: Match; data: DayData }) {
  const { home, away, homePlaceholder, awayPlaceholder } = sidesOf(match, data);
  const isHome = home?.id === team.id;
  const other = isHome ? away : home;
  const score = data.scores[match.id];
  const outcome = outcomeFor(team.id, match, score);
  const kicks = shootoutOf(score);
  const started = match.status !== "scheduled";
  const pair = (h: number, a: number) => (isHome ? `${h}\u2013${a}` : `${a}\u2013${h}`);
  return (
    <Link href={`/matches/${match.id}`} className="grid min-h-16 grid-cols-[2.5rem_1fr_auto] items-center gap-3 py-2 -outline-offset-2 hover:bg-cloth">
      {outcome ? <OutcomeMark outcome={outcome} /> : <TeamShirt team={other} size={32} />}
      <span className="min-w-0">
        <span className="block font-semibold break-words">v {other?.name ?? (isHome ? awayPlaceholder : homePlaceholder)}</span>
        <span className="block text-sm text-dust">{matchLabel(match)}{match.walkoverWinnerId !== null && ", walkover"}{kicks && `, ${pair(kicks.home, kicks.away)} on penalties`}</span>
      </span>
      <span className="text-right">
        {isLive(match) && <LiveBadge className="mr-3 text-sm" />}
        <span className={cx("figures text-xl", started && "text-gold-light")}>
          {started ? pair(score?.home ?? 0, score?.away ?? 0) : formatKickoff(expectedAt(match, data.schedule))}
        </span>
      </span>
    </Link>
  );
}
