import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { KnockoutPanel } from "@/components/knockouts/knockout-panel";
import { PageShell } from "@/components/shell";
import { buttonClass, StandingsTable, StatusMessage } from "@/components/ui";
import { getUser, hasRole } from "@/lib/server/auth";
import { loadTournament } from "@/lib/server/data";
import { listBackups } from "@/lib/server/backups";
import { knockoutState } from "@/lib/server/knockouts";

export const metadata: Metadata = { title: "Knockouts and backups" };

const savedAt = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export default async function KnockoutsPage() {
  const user = await getUser();
  if (!user) redirect("/login?next=/console/knockouts");
  if (!hasRole(user, "admin")) redirect("/login");
  const [data, backups] = await Promise.all([loadTournament(), listBackups(user)]);
  const { standings, ...state } = knockoutState(data);
  return (
    <PageShell title="Knockouts and backups" account={{ name: user.displayName || user.email, role: user.role }}>
      <p className="mb-6"><Link href="/console" className="inline-flex min-h-tap items-center font-bold text-accent underline underline-offset-4">Back to matches</Link></p>
      <div className="flex flex-col gap-12">
        <section aria-labelledby="teams">
          <h2 id="teams" className="mb-4 headline text-2xl">Who plays the knockouts</h2>
          <KnockoutPanel state={state} teams={data.teams} />
        </section>
        <section aria-labelledby="table">
          <h2 id="table" className="mb-4 headline text-2xl">Table</h2>
          <StandingsTable rows={standings} teams={data.teams} />
        </section>
        <section aria-labelledby="files">
          <h2 id="files" className="mb-2 headline text-2xl">Save a copy</h2>
          <p className="mb-4 max-w-prose text-muted">
            The site saves a full backup by itself after every match. Download one now and then too, so that a copy is on your laptop. It holds everything except the picture files themselves.
          </p>
          <div className="flex flex-wrap gap-3">
            <a href="/console/knockouts/export?kind=backup" download className={buttonClass("primary")}>Save full backup</a>
            <a href="/console/knockouts/export?kind=scores" download className={buttonClass("quiet")}>Save scores for Excel</a>
          </div>
          <h3 className="mt-8 mb-2 text-lg font-bold">Saved by the site</h3>
          {!backups.ok ? <StatusMessage tone="error">{backups.error}</StatusMessage>
            : backups.data.length === 0 ? <p className="text-muted">None yet. The first one is saved after the first match.</p> : (
              <ul className="max-w-2xl">
                {backups.data.map((b) => (
                  <li key={b.name} className="flex min-h-tap flex-wrap items-center justify-between gap-x-4 border-t border-line">
                    <span>After Match {Number(b.name.slice(12, 14))}, {savedAt.format(new Date(b.at))}</span>
                    <a href={`/console/knockouts/export?saved=${b.name}`} download className="inline-flex min-h-tap items-center font-bold text-accent underline underline-offset-4">
                      Download<span className="sr-only"> the backup after Match {Number(b.name.slice(12, 14))}</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
        </section>
      </div>
    </PageShell>
  );
}
