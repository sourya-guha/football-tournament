import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { KnockoutPanel } from "@/components/knockouts/knockout-panel";
import { PageShell } from "@/components/shell";
import { buttonClass, StandingsTable } from "@/components/ui";
import { getUser, hasRole } from "@/lib/server/auth";
import { loadTournament } from "@/lib/server/data";
import { knockoutState } from "@/lib/server/knockouts";

export const metadata: Metadata = { title: "Knockouts and backups" };

export default async function KnockoutsPage() {
  const user = await getUser();
  if (!user) redirect("/login?next=/console/knockouts");
  if (!hasRole(user, "admin")) redirect("/login");
  const data = await loadTournament();
  const { standings, ...state } = knockoutState(data);
  return (
    <PageShell title="Knockouts and backups" account={{ name: user.displayName || user.email, role: user.role }}>
      <p className="mb-8"><Link href="/console" className="text-dust underline underline-offset-4 hover:text-ivory">Back to matches</Link></p>
      <div className="flex flex-col gap-12">
        <section aria-labelledby="teams">
          <h2 id="teams" className="mb-4 font-display text-xl font-semibold">Who plays the knockouts</h2>
          <KnockoutPanel state={state} teams={data.teams} />
        </section>
        <section aria-labelledby="table">
          <h2 id="table" className="mb-4 font-display text-xl font-semibold">Table</h2>
          <StandingsTable rows={standings} teams={data.teams} />
        </section>
        <section aria-labelledby="files">
          <h2 id="files" className="mb-2 font-display text-xl font-semibold">Save a copy</h2>
          <p className="mb-4 max-w-prose text-dust">
            Do this after every match. {user.role === "admin" ? "Keep the full backup on two devices. It holds everything except the picture files themselves." : "The admin can also save a full backup."}
          </p>
          <div className="flex flex-wrap gap-3">
            {user.role === "admin" && <a href="/console/knockouts/export?kind=backup" download className={buttonClass("primary")}>Save full backup</a>}
            <a href="/console/knockouts/export?kind=scores" download className={buttonClass("quiet")}>Save scores for Excel</a>
          </div>
        </section>
      </div>
    </PageShell>
  );
}
