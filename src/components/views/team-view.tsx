import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import type { LiveSnapshot, Match, Player, Team } from "@/lib/types";
import { posterOf } from "../teams/posters";
import { cx } from "../ui/cx";
import { EmptyState } from "../ui/empty-state";
import { FormMarks } from "../ui/form-marks";
import { formatKickoff, matchLabel } from "../ui/labels";
import { LiveBadge } from "../ui/live-badge";
import { PlayerAvatar } from "../ui/player-avatar";
import { TeamShirt } from "../ui/team-name";
import { TeamFormation } from "./team-formation";
import { expectedAt, inOrder, isLive, knockoutSlots, ordinal, outcomeFor, plural, rolesOf, shootoutOf, sidesOf, type DayData } from "./helpers";

type Props = {
  team: Team;
  /** The current squad, without removed players. */
  players: Player[];
  data: DayData & Pick<LiveSnapshot, "standings" | "openedGambles">;
  /** Hides or shows the poster. For admins only. */
  posterControl?: ReactNode;
};

const SECTION = "headline text-2xl";

/** One team. Goes in a PageShell without a title. Draw it on the server: see `posterOf`. */
export function TeamView({ team, players, data, posterControl }: Props) {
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
  const poster = posterOf(team);

  return (
    <div className={cx("grid gap-x-10 gap-y-6 pt-2 lg:pt-6", poster && "md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:grid-rows-[auto_1fr]")}>
      {/* The name comes first when read out and on phones; the poster stands beside it on laptops. */}
      <header className={cx("min-w-0", poster && "md:col-start-2")}>
        <div className="flex items-center gap-3 md:gap-4">
          <TeamShirt team={team} size={60} />
          <h1 className="headline min-w-0 text-section break-words">{team.name}</h1>
        </div>
        <p className="mt-2 text-muted">Group {team.group}. Captain {team.captainName}.</p>
        {row && row.played > 0 && (
          <div className="mt-4 flex flex-wrap items-end gap-x-10 gap-y-3">
            <p><span className="figures text-3xl">{ordinal(row.position)}</span> <span className="text-muted">with {plural(row.points, "point")}</span></p>
            {form.length > 0 && (
              <div>
                <h2 className="mb-1 text-sm text-muted">Form, latest last</h2>
                <FormMarks form={form} />
              </div>
            )}
          </div>
        )}
        {gamble && (
          <p className="mt-4">
            {team.captainName} gambled on a {gamble.pick} in <Link href={`/matches/${gamble.matchId}`} className="text-accent underline underline-offset-4">Match {gamble.matchId}</Link>.
          </p>
        )}
      </header>

      {(poster || posterControl) && (
        <div className={cx("flex min-w-0 flex-col gap-3", poster && "md:col-start-1 md:row-span-2 md:row-start-1")}>
          {poster && <Image {...poster} alt={`${team.name} team poster`} unoptimized preload className="h-auto w-full rounded-card" />}
          {posterControl}
        </div>
      )}

      <div className={cx("grid min-w-0 content-start gap-10", poster ? "md:col-start-2" : "lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-16")}>
        {squad.length > 0 && (
          <section>
            <h2 className={cx(SECTION, "mb-3")}>Formation</h2>
            <TeamFormation team={team} squad={squad} />
          </section>
        )}
        <section>
          <h2 className={cx(SECTION, "mb-2")}>Squad{squad.length > 0 && <span className="font-sans text-base font-normal text-muted">, {plural(squad.length, "player")}</span>}</h2>
          {squad.length === 0 ? (
            <EmptyState title="No players yet">{team.captainName} hasn&apos;t added the squad.</EmptyState>
          ) : (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] gap-x-6">
              {squad.map((p) => (
                <li key={p.id} className="border-b border-line">
                  <Link href={`/players/${p.id}`} className="group flex min-h-16 items-center gap-3 py-1 -outline-offset-2">
                    <span className="w-10 shrink-0 font-headline text-2xl font-black text-accent tabular-nums">{p.jerseyNo}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block leading-5 font-semibold break-words underline-offset-4 group-hover:underline">{p.name}</span>
                      <span className="block text-sm text-muted">{rolesOf(p)}</span>
                    </span>
                    {p.photoUrl && <PlayerAvatar player={p} size={44} />}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section>
          <h2 className={cx(SECTION, "mb-2")}>Matches</h2>
          {matches.length === 0 ? <p className="text-muted">No matches yet.</p> : (
            <ul>{matches.map((m) => <li key={m.id} className="border-b border-line"><TeamMatch team={team} match={m} data={data} /></li>)}</ul>
          )}
        </section>
      </div>
    </div>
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
    <Link href={`/matches/${match.id}`} className="grid min-h-16 grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-3 py-2 -outline-offset-2 hover:bg-surface">
      <TeamShirt team={other} size={30} />
      <span className="min-w-0">
        <span className="block font-semibold break-words">v {other?.name ?? (isHome ? awayPlaceholder : homePlaceholder)}</span>
        <span className="block text-sm text-muted">{matchLabel(match)}{match.walkoverWinnerId !== null && ", walkover"}{kicks && `, ${pair(kicks.home, kicks.away)} on penalties`}</span>
      </span>
      <span className="flex items-center gap-3">
        {isLive(match) && <LiveBadge className="text-sm" />}
        {outcome && <FormMarks form={[outcome]} />}
        <span className="figures text-xl">
          {started ? pair(score?.home ?? 0, score?.away ?? 0) : formatKickoff(expectedAt(match, data.schedule))}
        </span>
      </span>
    </Link>
  );
}
