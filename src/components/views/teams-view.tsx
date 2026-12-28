import Image from "next/image";
import Link from "next/link";
import type { LiveSnapshot, StandingRow, Team } from "@/lib/types";
import { posterOf } from "../teams/posters";
import styles from "../teams/teams.module.css";
import { cx } from "../ui/cx";
import { EmptyState } from "../ui/empty-state";
import { teamPaint } from "../ui/team-colours";
import { TeamShirt } from "../ui/team-name";
import { ordinal, plural } from "./helpers";

/** A card for each team. Goes in a PageShell with the title "Teams". Draw it on the server: see `posterOf`. */
export function TeamsView({ teams, standings }: Pick<LiveSnapshot, "teams" | "standings">) {
  if (teams.length === 0) return <EmptyState title="No teams yet">They will be listed here soon.</EmptyState>;
  return (
    <>
      <p className="-mt-2 mb-6 text-muted">Six teams, two groups. Tap a team for its squad and results.</p>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[...teams].sort((a, b) => a.group.localeCompare(b.group) || a.id - b.id).map((team, i) => (
          <li key={team.id}><TeamCard team={team} row={standings.find((s) => s.teamId === team.id)} first={i === 0} /></li>
        ))}
      </ul>
      <p className="mt-6"><Link href="/leaders" className="inline-flex min-h-tap items-center font-bold text-accent underline underline-offset-4">Top scorers, assists and saves</Link></p>
    </>
  );
}

function TeamCard({ team, row, first }: { team: Team; row: StandingRow | undefined; first: boolean }) {
  const poster = posterOf(team);
  const paint = teamPaint(team);
  return (
    <Link href={`/teams/${team.id}`} style={paint.style} className={cx(styles.card, "flex h-full flex-col overflow-hidden rounded-card bg-team text-team-ink")}>
      <span className={cx(styles.picture, "night block")}>
        {poster ? (
          // Already made small, so the optimiser would only cost quota.
          <Image {...poster} alt="" unoptimized loading={first ? "eager" : "lazy"} className={styles.slide} />
        ) : (
          <span className={cx(styles.slide, styles.shirt, "grid h-full place-items-center")}><TeamShirt team={team} size={168} /></span>
        )}
      </span>
      <span className={cx("flex flex-1 items-center gap-3 px-4 pt-3 pb-4", paint.pale && "rounded-b-card inset-ring-2 inset-ring-line")}>
        <TeamShirt team={team} size={44} ground={paint.ground} />
        <span className="min-w-0 flex-1">
          <span className="headline block text-[1.8125rem] break-words">{team.name}</span>
          <span className="block">Group {team.group}, captain {team.captainName}</span>
        </span>
        {row && row.played > 0 && (
          <span className="shrink-0 text-right">
            <span className="figures block text-xl">{ordinal(row.position)}</span>
            <span className="block text-sm">{plural(row.points, "point")}</span>
          </span>
        )}
      </span>
    </Link>
  );
}
