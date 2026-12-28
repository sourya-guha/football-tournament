"use client";

import type { LiveSnapshot } from "@/lib/types";
import { cx } from "../ui/cx";
import { EmptyState } from "../ui/empty-state";
import { formatKickoff, matchLabel } from "../ui/labels";
import { BracketView } from "./bracket-view";
import { DayFixture } from "./fixtures";
import { dayItems, formatDay, inOrder, isLive } from "./helpers";
import styles from "./matches.module.css";
import { StaleNotice } from "./time";
import { useServerNow } from "./use-server-now";

const TITLE = "headline text-title";

/** The whole day, then the bracket. Goes in a PageShell without a title, and with `pb-0!` because it ends in navy. */
export function MatchesView({ snapshot, offsetMs, stale = false, epoch }: { snapshot: LiveSnapshot; offsetMs?: number; stale?: boolean; epoch?: number }) {
  const time = { serverNow: snapshot.serverNow, offsetMs };
  const nowMs = useServerNow(time, 10_000);
  const matches = inOrder(snapshot.matches);
  const [first] = matches;
  if (!first) {
    return (
      <div className="pb-16">
        <h1 className={cx(TITLE, "mt-2 mb-4 md:mb-6")}>Matches</h1>
        <EmptyState title="No matches yet">The fixtures for 1 January will be here soon.</EmptyState>
      </div>
    );
  }

  const live = matches.find(isLive);
  const upcoming = matches.find((m) => m.status === "scheduled");
  // Worth a jump link only once the day has moved past the top of the list.
  const jump = [live ?? upcoming].find((m) => m && m.id > 2);
  const knockout = matches.find((m) => m.stage !== "group");
  const jumpLink = "inline-flex min-h-tap items-center font-bold text-accent underline underline-offset-4";
  return (
    <>
      <div className="page-bleed page-top bg-pale pt-6 pb-10 md:pt-10 md:pb-16">
        {stale && <StaleNotice time={time} what="schedule" className="mb-4" />}
        <h1 className={TITLE}>Matches</h1>
        <p className="mt-2 text-muted">{formatDay(first.plannedAt)}. The order is fixed; times are estimates.</p>
        <p className="mb-3 flex flex-wrap gap-x-6">
          {jump && <a href={`#match-${jump.id}`} className={jumpLink}>{live ? "Live" : "Next"}: {matchLabel(jump)}</a>}
          <a href="#knockouts" className={jumpLink}>Road to the Final</a>
        </p>
        <ol className="mx-auto flex max-w-[53.75rem] flex-col gap-2.5">
          {dayItems(matches, snapshot.schedule).map((item) =>
            item.kind === "break" ? (
              <li key={item.label} className="flex flex-wrap items-baseline justify-center gap-x-3 py-2.5">
                <span className="font-bold">{item.label}</span>
                <span className="figures text-lg">{formatKickoff(item.startsAt)}</span>
                <span className="text-muted">{item.minutes} minutes</span>
              </li>
            ) : (
              <li key={item.match.id} id={`match-${item.match.id}`} className={styles.row}>
                <DayFixture match={item.match} day={snapshot} nowMs={nowMs} events={snapshot.current?.matchId === item.match.id ? snapshot.current.events : undefined} />
              </li>
            ),
          )}
        </ol>
      </div>
      <section id="knockouts" aria-labelledby="knockouts-title" className="night page-bleed -scroll-mt-7 pt-10 pb-4 md:pt-16 md:pb-10 lg:-scroll-mt-4">
        <h2 id="knockouts-title" className="headline text-section">Road to the Final</h2>
        <p className="mt-2 max-w-prose text-muted">
          The top 4 play on, and first and second get two chances to reach the Final.
          {knockout && ` Knockouts are ${Math.round(knockout.halfLengthS / 60)} minutes a half.`} Level at full time means penalties.
        </p>
        <BracketView {...snapshot} epoch={epoch} />
      </section>
    </>
  );
}
