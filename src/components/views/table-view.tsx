"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import type { LiveSnapshot, Match } from "@/lib/types";
import { GambleList } from "../gamble/gamble-list";
import { Stadium } from "../shell/stadium";
import { AnimatedStandings } from "../motion";
import { EmptyState } from "../ui/empty-state";
import type { FormResult } from "../ui/form-marks";
import { StandingsTable } from "../ui/standings-table";
import { inOrder, isLive, outcomeFor, sidesOf } from "./helpers";
import { StaleNotice } from "./time";

type TableData = Pick<LiveSnapshot, "teams" | "matches" | "scores" | "standings">;

/** Keeps the same object for as long as its contents are the same. */
function useSameContent<T>(value: T): T {
  const [kept, setKept] = useState(value);
  if (kept === value || JSON.stringify(kept) === JSON.stringify(value)) return kept;
  setKept(value);
  return value;
}

/** Each team's finished group matches, oldest first. */
function formOf({ teams, matches, scores }: TableData): Record<number, FormResult[]> {
  const playedAt = (m: Match) => Date.parse(m.h1StartedAt ?? m.finishedAt ?? m.plannedAt);
  const group = inOrder(matches).filter((m) => m.stage === "group").sort((a, b) => playedAt(a) - playedAt(b));
  return Object.fromEntries(teams.map((t) => [
    t.id,
    group.filter((m) => m.homeTeamId === t.id || m.awayTeamId === t.id).flatMap((m) => outcomeFor(t.id, m, scores[m.id]) ?? []),
  ]));
}

/** The points table with live data. It explains tie-breaks itself, and rows move when the table changes. */
export function TableBlock({ data, epoch, heading, board, children }: { data: TableData; epoch?: number; /** Shown inside the card. */ heading?: ReactNode; board?: boolean; /** Notes under a board. */ children?: ReactNode }) {
  // Every poll brings a new copy, and a new `rows` means a change.
  const rows = useSameContent(data.standings);
  if (data.standings.length === 0) return <EmptyState title="No table yet">It appears once the teams are in.</EmptyState>;
  return (
    // Changes missed while away are shown at once, by starting afresh.
    <AnimatedStandings key={epoch} rows={rows}>
      <StandingsTable rows={rows} teams={data.teams} form={formOf(data)} heading={heading} board={board}>{children}</StandingsTable>
    </AnimatedStandings>
  );
}

/** Goes in a PageShell without a title: the h1 stands on the turf with the table. */
export function TableView({ snapshot, offsetMs, stale = false, epoch }: { snapshot: LiveSnapshot; offsetMs?: number; stale?: boolean; epoch?: number }) {
  const live = snapshot.matches.find((m) => m.stage === "group" && isLive(m));
  const sides = live && sidesOf(live, snapshot);
  const played = snapshot.matches.some((m) => m.stage === "group" && m.status === "finished");
  return (
    <div className="flex flex-col gap-4">
      <Stadium first scene="turf" className="pt-2 pb-8 md:min-h-[56.3vw] md:pt-4 md:pb-10">
        <div className="mx-auto max-w-[67.5rem]">
        {/* The whole ground shows above the table on a phone, with plain navy below it. On a laptop it is behind the table. */}
        <h1 className="min-h-[calc(56.3vw+0.25rem)] font-headline text-[3rem] leading-none font-black text-shadow-[0_2px_14px_#02081a] md:min-h-[16.5vw] md:text-[4.75rem]">Table</h1>
        {stale && <div className="mb-4 rounded-[8px] bg-navy md:px-4 md:py-2"><StaleNotice time={{ serverNow: snapshot.serverNow, offsetMs }} what="table" /></div>}
        <TableBlock data={snapshot} epoch={epoch} board>
          {!played && snapshot.standings.length > 0 && <p>Everyone starts level. The table changes after each match.</p>}
          {live && (
            <p>
              <Link href={`/matches/${live.id}`} className="py-3 font-bold text-accent underline underline-offset-4">
                {sides?.home?.name} v {sides?.away?.name}
              </Link>{" "}
              is being played now. It counts here at full time.
            </p>
          )}
        </TableBlock>
        </div>
      </Stadium>
      <p className="max-w-prose text-muted">Each captain&apos;s gamble is worth +1 if right and {"\u2212"}1 if wrong or if the match is drawn.</p>
      {snapshot.gambles.length > 0 && (
        <section aria-labelledby="gambles-title" className="mt-6">
          <h2 id="gambles-title" className="mb-3 font-headline text-section font-extrabold">Gambles</h2>
          <GambleList teams={snapshot.teams} gambles={snapshot.gambles} />
          <p className="mt-3 max-w-prose text-sm text-muted">Each captain gambles once. The match and the pick stay secret until half time, when the admin announces them on the ground. They appear here at full time.</p>
        </section>
      )}
      <p>
        <Link href="/leaders" className="inline-flex min-h-tap items-center font-bold text-accent underline underline-offset-4">Top scorers, assists and saves</Link>
      </p>
    </div>
  );
}
