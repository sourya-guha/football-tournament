import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ColoursPanel, LogPanel, PeoplePanel, type LogLine } from "@/components/auth/admin-panels";
import { PageShell } from "@/components/shell";
import { StatusMessage, Tabs } from "@/components/ui";
import { listAudit, listUsers } from "@/lib/server/admin";
import { getUser } from "@/lib/server/auth";
import { loadTournament } from "@/lib/server/data";

export const metadata: Metadata = { title: "Admin" };

const time = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", second: "2-digit" });

export default async function AdminPage() {
  const user = await getUser();
  if (!user) redirect("/login?next=/admin");
  if (user.role !== "admin") redirect("/login");
  const [people, audit, { teams }] = await Promise.all([listUsers(user), listAudit(user, { limit: 200 }), loadTournament()]);

  const names = new Map(people.ok ? people.data.map((p) => [p.id, p.displayName || p.email]) : []);
  const lines: LogLine[] = audit.ok
    ? audit.data.map((a) => {
        const [kind, id] = a.target.split(":");
        return {
          id: a.id,
          at: time.format(new Date(a.at)),
          who: (a.actorId && names.get(a.actorId)) || (a.action === "open_gamble" ? "Automatic" : "Unknown account"),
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
