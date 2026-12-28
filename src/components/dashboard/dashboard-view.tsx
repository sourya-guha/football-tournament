"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { GambleStatus } from "@/components/gamble/gamble-list";
import { cx, StatusMessage, TeamName } from "@/components/ui";
import type { CaptainRow, HealthRow, ServerResult, VisitRows } from "./types";

const REFRESH_MS = 30_000;
const SLOW_MS = 1500;
const isReady = (c: CaptainRow) => c.players >= 6 && c.hasKeeper;

export function DashboardView({ visits, captains, health }: {
  visits: ServerResult<VisitRows>;
  captains: ServerResult<CaptainRow[]>;
  health: ServerResult<HealthRow>;
}) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [router]);

  const teams = captains.ok ? captains.data : [];
  const outOf = (n: number) => (captains.ok ? `${n}/${teams.length}` : "–");
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:col-span-3 lg:grid-cols-6">
        <Tile label="Watching now" value={visits.ok ? visits.data.watchingNow : "–"} />
        <Tile label="Visitors so far" value={visits.ok ? visits.data.visitors : "–"} />
        <Tile label="On phones" value={visits.ok ? visits.data.phones : "–"} />
        <Tile label="Captains with an account" value={outOf(teams.filter((c) => c.captain).length)} />
        <Tile label="Squads ready" value={outOf(teams.filter(isReady).length)} />
        <Tile label="Gambles placed" value={outOf(teams.filter((c) => c.gamble.status !== "not_gambled").length)} />
      </dl>

      <Panel title="Captains" className="lg:col-span-3">
        {captains.ok ? <Captains rows={captains.data} /> : <StatusMessage tone="error">{captains.error}</StatusMessage>}
      </Panel>

      <Panel title="Site health">
        {health.ok ? <Health health={health.data} /> : <StatusMessage tone="error">The database isn&apos;t answering. Scores can&apos;t be saved until it does.</StatusMessage>}
      </Panel>

      <Panel title="Most viewed pages" className="lg:col-span-2">
        {!visits.ok ? <StatusMessage tone="error">{visits.error}</StatusMessage>
          : visits.data.pages.length === 0 ? <p className="text-muted">No visits counted yet.</p> : (
          <ol>
            {visits.data.pages.map((p) => (
              <li key={p.path} className="flex min-h-tap items-center justify-between gap-4 border-t border-line first:border-t-0">
                <span className="min-w-0 break-words">{p.label}</span>
                <span className="figures text-lg">{p.views}</span>
              </li>
            ))}
          </ol>
        )}
        <p className="mt-3 text-sm text-muted">Visits are counted by browser, without names. Someone using a phone and a laptop counts twice.</p>
      </Panel>
    </div>
  );
}

function Panel({ title, className, children }: { title: string; className?: string; children: ReactNode }) {
  return (
    <section className={cx("min-w-0 rounded-card bg-surface px-4 py-4 md:px-6", className)}>
      <h2 className="mb-3 headline text-2xl">{title}</h2>
      {children}
    </section>
  );
}

const Tile = ({ label, value }: { label: string; value: number | string }) => (
  <div className="flex flex-col-reverse justify-end gap-1 rounded-card bg-surface px-4 py-4">
    <dt className="leading-5 text-muted">{label}</dt>
    <dd className="figures text-3xl text-ink">{value}</dd>
  </div>
);

function Health({ health }: { health: HealthRow }) {
  const slow = health.databaseMs > SLOW_MS;
  return (
    <dl>
      <Row label="Database" good={!slow}>{slow ? "Slow" : "Working"}, answered in {(health.databaseMs / 1000).toFixed(2)} s</Row>
      <Row label="Last backup" good={health.lastBackup !== null && health.finishedSinceBackup === 0}>
        {health.lastBackup ?? "None saved yet"}
        {health.finishedSinceBackup > 0 && (
          <span className="block text-sm">{health.finishedSinceBackup} finished {health.finishedSinceBackup === 1 ? "match isn't" : "matches aren't"} in a backup</span>
        )}
        <Link href="/console/knockouts" className="flex min-h-tap items-center font-bold text-accent underline underline-offset-4">Save a backup</Link>
      </Row>
      <Row label="Last match event saved">{health.lastEvent ?? "None yet"}</Row>
    </dl>
  );
}

const Row = ({ label, good, children }: { label: string; good?: boolean; children: ReactNode }) => (
  <div className="border-t border-line py-3 first:border-t-0">
    <dt className="text-sm text-muted">{label}</dt>
    <dd className={cx(good === true && "text-good", good === false && "text-bad")}>{children}</dd>
  </div>
);

function Captains({ rows }: { rows: CaptainRow[] }) {
  return (
    <ul>
      {rows.map((c) => (
        <li key={c.team.id} data-testid={`captain-check-${c.team.id}`} className="grid gap-x-6 gap-y-1 border-t border-line py-3 first:border-t-0 md:grid-cols-[1.2fr_1.6fr_1.2fr_1.2fr] md:items-center">
          <TeamName team={c.team} className="font-semibold" />
          <span className={cx("min-w-0 break-words", !c.captain && "text-muted")}>
            {c.captain ? c.captain.name : `No account for ${c.team.captainName} yet`}
            {c.captain && <span className="block text-sm text-muted">{c.seen ? `Last opened their team page ${c.seen}` : "Hasn't opened their team page yet"}</span>}
          </span>
          <span>
            {c.players} {c.players === 1 ? "player" : "players"}, {c.photos} with a photo
            {!isReady(c) && <span className="block text-sm text-bad">{c.players < 6 ? "Needs at least 6 players" : "Needs a goalkeeper"}</span>}
          </span>
          <GambleStatus gamble={c.gamble} />
        </li>
      ))}
    </ul>
  );
}
