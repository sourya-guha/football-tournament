import type { Metadata } from "next";
import { LogPanel, type LogLine } from "@/components/auth/admin-panels";
import { PageShell } from "@/components/shell";
import { StatusMessage } from "@/components/ui";
import { listAudit, listUsers } from "@/lib/server/admin";
import { loadTournament } from "@/lib/server/data";
import { requireAdmin } from "../guard";
import { logSentence } from "./sentence";

export const metadata: Metadata = { title: "Change log" };

const time = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", second: "2-digit" });

export default async function LogPage() {
  const { user, account } = await requireAdmin("/admin/log");
  const [people, audit, { teams, matches, players, removedPlayers }] = await Promise.all([listUsers(user), listAudit(user, { limit: 200 }), loadTournament()]);
  const names = new Map(people.ok ? people.data.map((p) => [p.id, p.displayName || p.email]) : []);
  const known = { teams, matches, players: [...players, ...removedPlayers], people: names };
  // Only the sentence goes to the browser, never the rows behind it.
  const lines: LogLine[] = audit.ok
    ? audit.data.map((a) => ({
        id: a.id,
        at: time.format(new Date(a.at)),
        who: (a.actorId && names.get(a.actorId)) || (a.action === "open_gamble" || a.action === "restore_backup" || a.action === "auto_backup" ? "Automatic" : "Unknown account"),
        text: logSentence(a, known),
      }))
    : [];
  return (
    <PageShell title="Change log" account={account}>
      {audit.ok ? <LogPanel lines={lines} /> : <StatusMessage tone="error">{audit.error}</StatusMessage>}
    </PageShell>
  );
}
