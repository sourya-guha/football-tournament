"use client";

import Link from "next/link";
import { useState } from "react";
import type { LiveSnapshot } from "@/lib/types";
import { GambleList } from "../gamble/gamble-list";
import { AnimatedStandings } from "../motion";
import { EmptyState } from "../ui/empty-state";
import { StandingsTable } from "../ui/standings-table";
import { isLive, sidesOf } from "./helpers";
import { StaleNotice } from "./time";

type TableData = Pick<LiveSnapshot, "teams" | "matches" | "scores" | "standings">;

/** Keeps the same object for as long as its contents are the same. */
function useSameContent<T>(value: T): T {
  const [kept, setKept] = useState(value);
  if (kept === value || JSON.stringify(kept) === JSON.stringify(value)) return kept;
  setKept(value);
  return value;
}

/** StandingsTable, edge to edge on phones. It explains tie-breaks itself, and rows move when the table changes. */
export function TableBlock({ data, epoch }: { data: TableData; epoch?: number }) {
  // Every poll brings a new copy, and a new `rows` means a change.
  const rows = useSameContent(data.standings);
  if (data.standings.length === 0) return <EmptyState title="No table yet">It appears once the teams are in.</EmptyState>;
  return (
    // Changes missed while away are shown at once, by starting afresh.
    <AnimatedStandings key={epoch} rows={rows} className="-mx-4 md:mx-0 [&>div>div]:px-4 md:[&>div>div]:px-0">
      <StandingsTable rows={rows} teams={data.teams} />
    </AnimatedStandings>
  );
}

/** Goes in a PageShell with the title "Table". */
export function TableView({ snapshot, offsetMs, stale = false, epoch }: { snapshot: LiveSnapshot; offsetMs?: number; stale?: boolean; epoch?: number }) {
  const live = snapshot.matches.find((m) => m.stage === "group" && isLive(m));
  const sides = live && sidesOf(live, snapshot);
  const played = snapshot.matches.some((m) => m.stage === "group" && m.status === "finished");
  return (
    <div className="flex flex-col gap-4">
      {stale && <StaleNotice time={{ serverNow: snapshot.serverNow, offsetMs }} what="table" />}
      {!played && snapshot.standings.length > 0 && <p className="max-w-prose">Everyone starts level. The table changes after each match.</p>}
      {live && (
        <p className="max-w-prose">
          <Link href={`/matches/${live.id}`} className="py-3 underline underline-offset-4">
            {sides?.home?.name} v {sides?.away?.name}
          </Link>{" "}
          is being played now. It counts here at full time.
        </p>
      )}
      <TableBlock data={snapshot} epoch={epoch} />
      <p className="max-w-prose text-sm text-dust">Win 4, draw 2, loss 0. Each captain&apos;s gamble is worth +1 if right and {"\u2212"}1 if wrong or if the match is drawn.</p>
      {snapshot.gambles.length > 0 && (
        <section aria-labelledby="gambles-title" className="mt-6">
          <h2 id="gambles-title" className="mb-3 font-display text-xl font-semibold">Gambles</h2>
          <GambleList teams={snapshot.teams} gambles={snapshot.gambles} />
          <p className="mt-3 max-w-prose text-sm text-dust">Each captain gambles once. The match and the pick stay secret until an organizer opens it at half time.</p>
        </section>
      )}
      <p>
        <Link href="/leaders" className="inline-flex min-h-tap items-center underline underline-offset-4">Top scorers, assists and saves</Link>
      </p>
    </div>
  );
}
