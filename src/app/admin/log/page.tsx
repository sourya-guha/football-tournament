import type { Metadata } from "next";
import { LogPanel, type LogLine } from "@/components/auth/admin-panels";
import { PageShell } from "@/components/shell";
import { StatusMessage } from "@/components/ui";
import { listAudit, listUsers } from "@/lib/server/admin";
import { requireAdmin } from "../guard";

export const metadata: Metadata = { title: "Change log" };

const time = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", second: "2-digit" });

export default async function LogPage() {
  const { user, account } = await requireAdmin("/admin/log");
  const [people, audit] = await Promise.all([listUsers(user), listAudit(user, { limit: 200 })]);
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
    <PageShell title="Change log" account={account}>
      {audit.ok ? <LogPanel lines={lines} /> : <StatusMessage tone="error">{audit.error}</StatusMessage>}
    </PageShell>
  );
}
