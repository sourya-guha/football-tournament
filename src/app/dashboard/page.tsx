import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DashboardView } from "@/components/dashboard/dashboard-view";
import { PageShell } from "@/components/shell";
import { findTrophy } from "@/components/trophies/order";
import { getUser } from "@/lib/server/auth";
import { loadTournament, type TournamentData } from "@/lib/server/data";
import { captainChecks, siteHealth, visitSummary } from "@/lib/server/visits";

export const metadata: Metadata = { title: "Dashboard" };

const shortTime = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

const written = (at: string | null | undefined) => (at ? shortTime.format(new Date(at)) : null);

const PAGES: Record<string, string> = { "/": "Live", "/table": "Table", "/matches": "Matches", "/teams": "Teams", "/leaders": "Top scorers", "/awards": "Awards", "/gallery": "Gallery", "/organizers": "Organizers" };

function pageName(path: string, { teams, matches, players, removedPlayers }: TournamentData): string {
  const [, kind, id] = path.split("/");
  const team = (teamId: number | null | undefined) => teams.find((t) => t.id === teamId)?.name;
  if (kind === "teams" && id) return team(Number(id)) ?? path;
  if (kind === "players") return [...players, ...removedPlayers].find((p) => p.id === id)?.name ?? "A removed player";
  if (kind === "matches" && id) {
    const match = matches.find((m) => m.id === Number(id));
    const [home, away] = [team(match?.homeTeamId), team(match?.awayTeamId)];
    return home && away ? `Match ${id}: ${home} v ${away}` : `Match ${id}`;
  }
  if (kind === "awards" && id) return findTrophy(id)?.info.name ?? path;
  return PAGES[path] ?? path;
}

export default async function DashboardPage() {
  const user = await getUser();
  if (!user) redirect("/login?next=/dashboard");
  if (user.role !== "admin") redirect("/login");
  const data = await loadTournament();
  const [visits, captains, health] = await Promise.all([visitSummary(user), captainChecks(user, data), siteHealth(user, data)]);
  return (
    <PageShell title="Dashboard" account={{ name: user.displayName || user.email, role: user.role }}>
      <DashboardView
        visits={visits.ok ? { ok: true, data: { ...visits.data, pages: visits.data.pages.map((p) => ({ ...p, label: pageName(p.path, data) })) } } : visits}
        captains={captains.ok ? { ok: true, data: captains.data.map((c) => ({ ...c, seen: written(c.captain?.lastSeenAt) })) } : captains}
        health={health.ok
          ? { ok: true, data: {
              databaseMs: health.data.databaseMs, finishedSinceBackup: health.data.finishedSinceBackup,
              lastBackup: written(health.data.lastBackupAt), lastEvent: written(health.data.lastEventAt),
            } }
          : health}
      />
    </PageShell>
  );
}
