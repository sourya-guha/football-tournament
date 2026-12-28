"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { breakAction, delayAction } from "@/app/console/actions";
import { Button, buttonClass, cx, formatKickoff, LiveBadge, matchLabel, StatusMessage, TeamName } from "@/components/ui";
import { GambleList } from "@/components/gamble/gamble-list";
import { stageOf } from "@/lib/tournament";
import type { Match, Stage } from "@/lib/types";
import { ConsoleFrame } from "./frame";
import { useConnection, useStore } from "./provider";
import type { ActResult, ListState, ServerResult } from "./types";
import { PHASES } from "./words";

const SLOTS: Record<Exclude<Stage, "group">, [string, string]> = {
  q1: ["1st place", "2nd place"],
  eliminator: ["3rd place", "4th place"],
  q2: ["Qualifier 1 loser", "Eliminator winner"],
  final: ["Qualifier 1 winner", "Qualifier 2 winner"],
};
const POLL_MS = 5_000;

export function MatchList({ initial, underMenu = false }: { initial: ListState | null; underMenu?: boolean }) {
  const store = useStore();
  const { connected } = useConnection();
  const [list, setList] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      try {
        const response = await fetch("/console/state", { cache: "no-store", signal: AbortSignal.timeout(8_000) });
        const result = (await response.json()) as ServerResult<ListState>;
        if (!stopped && result.ok) setList(result.data);
      } catch {
        // The connection status in the header says so.
      }
      if (!stopped) timer = setTimeout(load, POLL_MS);
    };
    timer = setTimeout(load, initial ? POLL_MS : 0);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [initial]);

  async function change(work: () => Promise<ActResult<Match>>) {
    setBusy(true);
    const result = await work();
    if (result.ok) {
      const fresh = await fetch("/console/state", { cache: "no-store" }).then((r) => r.json() as Promise<ServerResult<ListState>>).catch(() => null);
      if (fresh?.ok) setList(fresh.data);
    }
    setError(result.ok ? null : result.error);
    setBusy(false);
  }

  if (!list) {
    return (
      <ConsoleFrame title="Match console" userName={null} underMenu={underMenu}>
        <p className="px-4 py-6">The matches can&apos;t be loaded right now. Trying again.</p>
        <nav aria-label="Matches" className="flex flex-wrap gap-2 px-4">
          {Array.from({ length: 13 }, (_, i) => <Link key={i} href={`/console/${i + 1}`} className={buttonClass("quiet", "console")}>Match {i + 1}</Link>)}
        </nav>
      </ConsoleFrame>
    );
  }

  const live = list.matches.find((m) => m.status !== "scheduled" && m.status !== "finished");
  const next = list.matches.find((m) => m.status === "scheduled");
  const team = (id: number | null) => list.teams.find((t) => t.id === id) ?? null;
  const expected = (id: number) => list.schedule.find((s) => s.matchId === id)?.expectedAt;
  const off = busy || !connected;

  return (
    <ConsoleFrame title="Match console" userName={null} underMenu={underMenu}>
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-4 pb-10">
        {error && <StatusMessage tone="error">{error}</StatusMessage>}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {next && (
            <section aria-label="Delay" className="flex flex-wrap items-center gap-2">
              <h2 className="mr-2">
                <span className="font-semibold">Delay {matchLabel(next)}</span>{" "}
                <span className="text-muted" data-testid="delay">{next.delayMin === 0 ? "No delay added" : `${next.delayMin > 0 ? "+" : "−"}${Math.abs(next.delayMin)} min`}. Later matches follow.</span>
              </h2>
              {[-5, 5].map((step) => (
                <Button key={step} size="console" variant="quiet" disabled={off} className="figures w-20 text-lg" aria-label={`${step > 0 ? "Add" : "Take off"} 5 minutes`}
                  onClick={() => void change(() => store.act(null, () => delayAction({ matchId: next.id, minutes: next.delayMin + step })))}>
                  {step > 0 ? "+5" : "−5"}
                </Button>
              ))}
            </section>
          )}
          <Link href="/console/knockouts" className={buttonClass("quiet", "console", "ml-auto")}>Knockouts and final table</Link>
        </div>
        <ol className="flex flex-col rounded-card bg-surface">
          {list.matches.map((m) => {
            const isNext = m.id === next?.id;
            const isLive = m.id === live?.id;
            const at = expected(m.id) ?? m.plannedAt;
            const score = list.scores[m.id];
            const slots = m.stage === "group" ? undefined : SLOTS[m.stage];
            return (
              <li key={m.id} className="border-b border-line last:border-b-0">
                {m.breakBeforeMin > 0 && (
                  <div className="flex min-h-14 items-center gap-2 border-b border-line bg-page px-4 py-1 text-muted sm:pr-0 sm:pl-32">
                    <span className="flex-1">{m.breakLabel ?? "Break"}, {m.breakBeforeMin} min</span>
                    {m.status === "scheduled" && [-5, 5].map((step) => (
                      <Button key={step} size="console" variant="quiet" className="figures w-20 text-lg text-ink" disabled={off || m.breakBeforeMin + step < 0}
                        aria-label={`${step > 0 ? "Lengthen" : "Shorten"} ${m.breakLabel ?? "break"} before ${matchLabel(m)} by 5 minutes`}
                        onClick={() => void change(() => store.act(null, () => breakAction({ matchId: m.id, minutes: m.breakBeforeMin + step, label: m.breakLabel })))}>
                        {step > 0 ? "+5" : "−5"}
                      </Button>
                    ))}
                  </div>
                )}
                <Link
                  href={`/console/${m.id}`}
                  aria-current={isLive || (isNext && !live) ? "true" : undefined}
                  className={cx(
                    // On a phone the two teams stand one above the other, so each name keeps to one line.
                    "grid min-h-16 grid-cols-[5rem_minmax(0,1fr)] items-center gap-x-3 gap-y-1 border-l-4 px-3 py-2 hover:bg-raised sm:grid-cols-[7rem_1fr_auto] sm:gap-4 sm:px-4",
                    isLive ? "border-lime bg-raised" : isNext ? "border-action" : "border-transparent",
                  )}
                >
                  <span className="leading-5">
                    <span className="figures block text-lg">{formatKickoff(at)}</span>
                    <span className="text-sm text-muted">{matchLabel(m)}</span>
                  </span>
                  <span className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 font-semibold sm:flex sm:flex-wrap sm:gap-x-4">
                    <TeamName team={team(m.homeTeamId)} placeholder={slots?.[0]} className="col-start-1 row-start-1" />
                    {m.status === "scheduled" || !score ? <span className="text-muted max-sm:sr-only">v</span> : (
                      <span className="figures col-start-2 row-span-2 row-start-1 text-right text-xl text-ink">
                        {score.home}–{score.away}
                        {score.shootoutHome + score.shootoutAway > 0 && <span className="text-sm text-muted max-sm:block"> ({score.shootoutHome}–{score.shootoutAway} pens)</span>}
                      </span>
                    )}
                    <TeamName team={team(m.awayTeamId)} placeholder={slots?.[1]} className="col-start-1 row-start-2" />
                  </span>
                  <span className={cx("max-sm:col-start-2 sm:text-right", m.status === "scheduled" && !isNext && "max-sm:sr-only")}>
                    {isLive ? <LiveBadge phase={PHASES[stageOf(m)].toLowerCase()} />
                      : isNext ? <span className="font-semibold text-accent">Next, set line-ups</span>
                      : <span className="text-muted">{m.walkoverWinnerId !== null ? "Walkover" : PHASES[stageOf(m)]}</span>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
        <section aria-labelledby="gambles-title">
          <h2 id="gambles-title" className="mb-2 headline text-xl">Gambles</h2>
          <div className="rounded-card bg-surface px-4 py-2"><GambleList teams={list.teams} gambles={list.gambles} /></div>
        </section>
      </div>
    </ConsoleFrame>
  );
}
