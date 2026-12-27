"use client";

import type { LiveSnapshot } from "@/lib/types";
import { EmptyState } from "../ui/empty-state";
import { formatKickoff, matchLabel } from "../ui/labels";
import { BracketView } from "./bracket-view";
import { DayFixture } from "./fixtures";
import { dayItems, formatDay, inOrder, isLive } from "./helpers";
import { StaleNotice } from "./time";
import { useServerNow } from "./use-server-now";

/** The whole day, then the bracket. Goes in a PageShell with the title "Matches". */
export function MatchesView({ snapshot, offsetMs, stale = false, epoch }: { snapshot: LiveSnapshot; offsetMs?: number; stale?: boolean; epoch?: number }) {
  const time = { serverNow: snapshot.serverNow, offsetMs };
  const nowMs = useServerNow(time, 10_000);
  const matches = inOrder(snapshot.matches);
  const [first] = matches;
  if (!first) return <EmptyState title="No matches yet">The fixtures for 1 January will be here soon.</EmptyState>;

  const live = matches.find(isLive);
  const upcoming = matches.find((m) => m.status === "scheduled");
  // Worth a jump link only once the day has moved past the top of the list.
  const jump = [live ?? upcoming].find((m) => m && m.id > 2);
  return (
    <>
      {stale && <StaleNotice time={time} what="schedule" className="mb-4" />}
      <p className="text-dust">{formatDay(first.plannedAt)}. The order is fixed; times can move.</p>
      <p className="mb-3 flex flex-wrap gap-x-6">
        {jump && <a href={`#match-${jump.id}`} className="inline-flex min-h-tap items-center underline underline-offset-4">{live ? "Live" : "Next"}: {matchLabel(jump)}</a>}
        <a href="#knockouts" className="inline-flex min-h-tap items-center underline underline-offset-4">Knockouts</a>
      </p>
      {/* On laptops lunch starts the second column. */}
      <ol className="-mx-4 md:-mx-6 lg:columns-2 lg:gap-10">
        {dayItems(matches, snapshot.schedule).map((item) =>
          item.kind === "break" ? (
            <li key={`${item.label}-${item.startsAt}`} className={item.label === "Lunch" ? "break-inside-avoid lg:break-before-column" : "break-inside-avoid"}>
              <p className="my-2 grid grid-cols-[4rem_1fr] items-baseline gap-x-3 bg-cloth-raised px-4 py-3 md:grid-cols-[6rem_1fr] md:px-6 lg:mt-0">
                <span className="figures text-lg">{formatKickoff(item.startsAt)}</span>
                <span className="flex items-baseline justify-between gap-3">
                  <span className="font-display text-lg font-semibold">{item.label}</span>
                  <span className="text-sm text-dust">{item.minutes} minutes</span>
                </span>
              </p>
            </li>
          ) : (
            <li key={item.match.id} id={`match-${item.match.id}`} className="scroll-mt-4 break-inside-avoid">
              <DayFixture match={item.match} day={snapshot} nowMs={nowMs} events={snapshot.current?.matchId === item.match.id ? snapshot.current.events : undefined} />
            </li>
          ),
        )}
      </ol>
      <section id="knockouts" className="mt-10 scroll-mt-4 md:mt-16">
        <h2 className="font-display text-xl font-semibold md:text-2xl">Knockouts</h2>
        <p className="mt-1 mb-4 max-w-prose text-dust">The top 4 play on. First and second get two chances to reach the Final.</p>
        <BracketView {...snapshot} epoch={epoch} />
      </section>
    </>
  );
}
