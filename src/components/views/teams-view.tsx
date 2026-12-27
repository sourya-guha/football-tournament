import Link from "next/link";
import type { LiveSnapshot } from "@/lib/types";
import { EmptyState } from "../ui/empty-state";
import { TeamShirt } from "../ui/team-name";
import { ordinal, plural } from "./helpers";

/** Both groups. Goes in a PageShell with the title "Teams". */
export function TeamsView({ teams, standings }: Pick<LiveSnapshot, "teams" | "standings">) {
  if (teams.length === 0) return <EmptyState title="No teams yet">They will be listed here soon.</EmptyState>;
  return (
    <>
      <div className="grid gap-10 md:grid-cols-2 md:gap-16">
        {(["A", "B"] as const).map((group) => (
          <section key={group}>
            <h2 className="mb-1 text-lg text-dust">Group {group}</h2>
            <ul>
              {teams.filter((t) => t.group === group).map((team) => {
                const row = standings.find((s) => s.teamId === team.id);
                return (
                  <li key={team.id} className="border-t border-dust/25 first:border-t-0">
                    <Link href={`/teams/${team.id}`} className="group flex items-center gap-4 py-4">
                      <TeamShirt team={team} size={56} />
                      <span className="min-w-0 flex-1">
                        <span className="block font-display text-xl font-semibold break-words underline-offset-4 group-hover:underline">{team.name}</span>
                        <span className="block text-dust">Captain {team.captainName}</span>
                      </span>
                      {row && row.played > 0 && (
                        <span className="shrink-0 text-right">
                          <span className="figures block text-xl">{ordinal(row.position)}</span>
                          <span className="block text-sm text-dust">{plural(row.points, "point")}</span>
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      <p className="mt-10"><Link href="/leaders" className="inline-flex min-h-tap items-center underline underline-offset-4">Top scorers, assists and saves</Link></p>
    </>
  );
}
