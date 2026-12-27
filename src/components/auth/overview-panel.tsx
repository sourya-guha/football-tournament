"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { GambleStatus } from "@/components/gamble/gamble-list";
import { cx, StatusMessage, TeamName } from "@/components/ui";
import type { CaptainCheck, ServerResult, VisitSummary } from "./overview-types";

const REFRESH_MS = 30_000;

export function OverviewPanel({ visits, checks }: {
  visits: ServerResult<Omit<VisitSummary, "pages"> & { pages: { path: string; label: string; views: number }[] }>;
  /** `seen` is already written out in Indian time. */
  checks: ServerResult<(CaptainCheck & { seen: string | null })[]>;
}) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, REFRESH_MS);
    return () => clearInterval(timer);
  }, [router]);

  return (
    <div className="flex flex-col gap-10">
      <section>
        <h2 className="mb-3 font-display text-xl font-semibold">Captains</h2>
        {checks.ok ? <Captains checks={checks.data} /> : <StatusMessage tone="error">{checks.error}</StatusMessage>}
      </section>
      {visits.ok ? (
        <>
          <section>
            <h2 className="mb-3 font-display text-xl font-semibold">Visitors</h2>
            <dl className="flex flex-wrap gap-x-16 gap-y-4">
              <Number label="Watching now" value={visits.data.watchingNow} />
              <Number label="Visitors so far" value={visits.data.visitors} />
              <Number label="On phones" value={visits.data.phones} />
            </dl>
            <p className="mt-3 max-w-prose text-dust">Counted by browser, without names. Someone using a phone and a laptop counts twice.</p>
          </section>
          <section>
            <h2 className="mb-3 font-display text-xl font-semibold">Most viewed pages</h2>
            {visits.data.pages.length === 0 ? <p className="text-dust">No visits counted yet.</p> : (
              <ol className="max-w-2xl">
                {visits.data.pages.map((p) => (
                  <li key={p.path} className="flex min-h-tap items-center justify-between gap-4 border-t border-dust/20">
                    <span className="min-w-0 break-words">{p.label}</span>
                    <span className="figures text-lg">{p.views}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </>
      ) : <StatusMessage tone="error">{visits.error}</StatusMessage>}
    </div>
  );
}

const Number = ({ label, value }: { label: string; value: number }) => (
  <div className="flex flex-col-reverse">
    <dt className="text-dust">{label}</dt>
    <dd className="figures text-2xl text-gold-light">{value}</dd>
  </div>
);

function Captains({ checks }: { checks: (CaptainCheck & { seen: string | null })[] }) {
  return (
    <ul>
      {checks.map((c) => {
        const ready = c.players >= 6 && c.hasKeeper;
        return (
          <li key={c.team.id} data-testid={`captain-check-${c.team.id}`} className="grid gap-x-6 gap-y-1 border-t border-dust/20 py-3 md:grid-cols-[1.2fr_1.6fr_1.2fr_1.2fr] md:items-center">
            <TeamName team={c.team} className="font-semibold" />
            <span className={cx("min-w-0 break-words", !c.captain && "text-dust")}>
              {c.captain ? c.captain.name : `No account for ${c.team.captainName} yet`}
              {c.captain && <span className="block text-sm text-dust">{c.seen ? `Last opened their team page ${c.seen}` : "Hasn't opened their team page yet"}</span>}
            </span>
            <span>
              {c.players} {c.players === 1 ? "player" : "players"}, {c.photos} with a photo
              {!ready && <span className="block text-sm text-loss">{c.players < 6 ? "Needs at least 6 players" : "Needs a goalkeeper"}</span>}
            </span>
            <GambleStatus gamble={c.gamble} />
          </li>
        );
      })}
    </ul>
  );
}
