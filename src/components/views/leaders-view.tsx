import Link from "next/link";
import { leaders, type PlayerStats } from "@/lib/tournament/stats";
import type { Player, Team } from "@/lib/types";
import { EmptyState } from "../ui/empty-state";
import { PlayerAvatar } from "../ui/player-avatar";
import { TeamName } from "../ui/team-name";
import { plural, teamOf } from "./helpers";
import { Cards } from "./match-view";

type Props = {
  /** From playerStats, over the whole tournament. */
  stats: PlayerStats[];
  /** Include removed players, whose goals still count. */
  players: Player[];
  teams: Team[];
};

type Ranked = { s: PlayerStats; player: Player; team: Team | null; rank: number };

const SHOWN = 5;

/** Goals first and largest, then assists, saves and cards. Goes in a PageShell with the title "Leaders". */
export function LeadersView({ stats, players, teams }: Props) {
  const lists = leaders(stats);
  const byId = new Map(players.map((p) => [p.id, p]));
  /** Players level on the number share a rank. */
  const rank = (list: PlayerStats[], value: (s: PlayerStats) => number): Ranked[] =>
    list.flatMap((s) => {
      const player = byId.get(s.playerId);
      return player ? [{ s, player, team: teamOf(teams, s.teamId), rank: 1 + list.filter((o) => value(o) > value(s)).length }] : [];
    });
  const goals = rank(lists.goals, (s) => s.goals);
  const [top, ...chasing] = goals;
  const cardPoints = (s: PlayerStats) => s.yellows + 3 * s.reds;

  if (lists.goals.length + lists.assists.length + lists.saves.length + lists.cards.length === 0) {
    return <EmptyState title="No leaders yet">Scorers, assists and saves appear once the first match is under way.</EmptyState>;
  }
  return (
    <div className="flex flex-col gap-10 md:gap-16">
      <section>
        <h2 className="mb-4 font-display text-xl font-semibold">Goals</h2>
        {!top ? <p className="text-dust">No goals yet.</p> : (
          <div className="grid gap-6 md:grid-cols-2 md:gap-16">
            <Link href={`/players/${top.player.id}`} className="group flex items-end gap-4 self-start md:gap-6">
              <PlayerAvatar player={top.player} size={128} className="md:h-60! md:w-48!" />
              <span className="min-w-0">
                <span className="figures block text-[5.5rem] leading-[0.9] text-gold">{top.s.goals}<span className="sr-only"> goals</span></span>
                <span className="mt-2 block font-display text-xl leading-tight font-semibold break-words underline-offset-4 group-hover:underline md:text-2xl">{top.player.name}</span>
                <span className="block text-dust">{top.team?.name}</span>
              </span>
            </Link>
            <RankList items={chasing} value={(s) => s.goals} unit="goal" empty="Nobody else has scored yet." />
          </div>
        )}
      </section>
      <div className="grid gap-10 md:grid-cols-3">
        <section>
          <h2 className="mb-2 font-display text-xl font-semibold">Assists</h2>
          <RankList items={rank(lists.assists, (s) => s.assists)} value={(s) => s.assists} unit="assist" empty="No assists yet." />
        </section>
        <section>
          <h2 className="mb-2 font-display text-xl font-semibold">Saves</h2>
          <RankList items={rank(lists.saves, (s) => s.saves)} value={(s) => s.saves} unit="save" empty="No saves yet." />
        </section>
        <section>
          <h2 className="mb-2 font-display text-xl font-semibold">Cards</h2>
          <RankList items={rank(lists.cards, cardPoints)} empty="No cards. Long may it last." />
        </section>
      </div>
    </div>
  );
}

/** The first few, with the rest behind "Show". Without `value` it shows cards. */
function RankList({ items, value, unit = "", empty }: { items: Ranked[]; value?: (s: PlayerStats) => number; unit?: string; empty: string }) {
  if (items.length === 0) return <p className="text-dust">{empty}</p>;
  const row = ({ s, player, team, rank }: Ranked) => (
    <li key={player.id} className="border-t border-dust/25 first:border-t-0">
      <Link href={`/players/${player.id}`} className="group flex min-h-tap items-center gap-3 py-2">
        <span className="figures w-5 shrink-0 text-dust"><span className="sr-only">Rank </span>{rank}</span>
        <span className="min-w-0 flex-1 leading-5">
          <span className="block break-words underline-offset-4 group-hover:underline">{player.name}</span>
          <TeamName team={team} shirtSize={16} className="text-sm text-dust" />
        </span>
        {value ? <span className="figures text-xl">{value(s)}<span className="sr-only"> {plural(value(s), unit).split(" ")[1]}</span></span> : <Cards yellows={s.yellows} reds={s.reds} />}
      </Link>
    </li>
  );
  const rest = items.slice(SHOWN);
  return (
    <div>
      <ol>{items.slice(0, SHOWN).map(row)}</ol>
      {rest.length > 0 && (
        <details className="border-t border-dust/25">
          <summary className="flex min-h-tap items-center underline underline-offset-4">Show {rest.length} more</summary>
          <ol>{rest.map(row)}</ol>
        </details>
      )}
    </div>
  );
}
