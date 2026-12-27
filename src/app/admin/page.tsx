import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ColoursPanel, LogPanel, PeoplePanel, type LogLine } from "@/components/auth/admin-panels";
import { OverviewPanel } from "@/components/auth/overview-panel";
import { PageShell } from "@/components/shell";
import { StatusMessage, Tabs } from "@/components/ui";
import { listAudit, listUsers } from "@/lib/server/admin";
import { getUser } from "@/lib/server/auth";
import { loadTournament, type TournamentData } from "@/lib/server/data";
import { captainChecks, visitSummary } from "@/lib/server/visits";

export const metadata: Metadata = { title: "Admin" };

const time = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", second: "2-digit" });

const shortTime = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

const PAGES: Record<string, string> = { "/": "Live", "/table": "Table", "/matches": "Matches", "/teams": "Teams", "/leaders": "Top scorers" };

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
  return PAGES[path] ?? path;
}

export default async function AdminPage() {
  const user = await getUser();
  if (!user) redirect("/login?next=/admin");
  if (user.role !== "admin") redirect("/login");
  const data = await loadTournament();
  const { teams } = data;
  const [people, audit, visits, checks] = await Promise.all([
    listUsers(user), listAudit(user, { limit: 200 }), visitSummary(user), captainChecks(user, data),
  ]);

  const names = new Map(people.ok ? people.data.map((p) => [p.id, p.displayName || p.email]) : []);
  const lines: LogLine[] = audit.ok
    ? audit.data.map((a) => {
        const [kind, id] = a.target.split(":");
        return {
          id: a.id,
          at: time.format(new Date(a.at)),
          who: (a.actorId && names.get(a.actorId)) || "Unknown account",
          action: a.action.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase()),
          target: id && id.length < 4 ? `${kind} ${id}` : "",
        };
      })
    : [];

  return (
    <PageShell title="Admin" account={{ name: user.displayName || user.email, role: user.role }}>
      <Tabs
        label="Admin sections"
        tabs={[
          {
            id: "overview",
            label: "Overview",
            content: (
              <OverviewPanel
                visits={visits.ok ? { ok: true, data: { ...visits.data, pages: visits.data.pages.map((p) => ({ ...p, label: pageName(p.path, data) })) } } : visits}
                checks={checks.ok ? { ok: true, data: checks.data.map((c) => ({ ...c, seen: c.captain?.lastSeenAt ? shortTime.format(new Date(c.captain.lastSeenAt)) : null })) } : checks}
              />
            ),
          },
          {
            id: "people",
            label: "People",
            content: people.ok
              ? <PeoplePanel teams={teams} people={people.data} />
              : <StatusMessage tone="error">{people.error}</StatusMessage>,
          },
          { id: "colours", label: "Team colours", content: <ColoursPanel teams={teams} /> },
          { id: "log", label: "Change log", content: audit.ok ? <LogPanel lines={lines} /> : <StatusMessage tone="error">{audit.error}</StatusMessage> },
        ]}
      />
    </PageShell>
  );
}
