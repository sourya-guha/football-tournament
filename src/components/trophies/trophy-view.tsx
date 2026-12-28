"use client";

import Link from "next/link";
import type { AwardInfo } from "../awards/kinds";
import type { PublicAwards } from "../awards/types";
import { useLatestAwards } from "../awards/use-latest-awards";
import { CREDIT } from "../shell/credit";
import { trophyHref } from "./order";
import { TrophyStage } from "./trophy-stage";

const LINK = "inline-flex min-h-tap items-center font-bold text-accent underline underline-offset-4";

/** One trophy, large, with who won it once that is announced. `initial` holds public awards only. */
export function TrophyView({ info, previous, next, initial }: { info: AwardInfo; previous: AwardInfo; next: AwardInfo; initial: PublicAwards }) {
  const { awards, matches } = useLatestAwards(initial);
  const given = awards.filter((a) => a.kind === info.kind);

  return (
    <section className="night gutter">
      <div className="mx-auto flex min-h-[calc(100svh-var(--spacing-header)-var(--spacing-bottom-nav))] max-w-[72.5rem] flex-col pt-1 pb-4 text-center lg:min-h-[calc(100svh-var(--spacing-header-wide))] lg:pt-3">
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <Link href="/awards" className={LINK}>Back to awards</Link>
          <p className="text-sm text-muted">{CREDIT}</p>
        </div>
        <TrophyStage key={info.kind} info={info}>
          <h1 className="headline text-[clamp(2.125rem,5vw,3.5rem)]">{info.name}</h1>
          <div aria-live="polite" className="text-lg">
            {info.kind === "motm" ? (
              <>
                <p>{given.length ? "One for every match. So far:" : "One for every match. To be announced."}</p>
                {given.length > 0 && (
                  <ul className="mt-1 flex flex-wrap justify-center gap-x-10 text-base">
                    {matches.map((m) => {
                      const award = given.find((a) => a.matchId === m.id);
                      return award && <li key={m.id} className="py-1"><span className="text-muted">{m.label}:</span> <b className="text-trophy">{award.winner}</b></li>;
                    })}
                  </ul>
                )}
              </>
            ) : given[0] ? (
              <>
                <p className="font-bold text-trophy">{given[0].winner}</p>
                {given[0].detail && <p className="text-base">{given[0].detail}</p>}
              </>
            ) : (
              <p>To be announced</p>
            )}
          </div>
        </TrophyStage>
        <nav aria-label="Other trophies" className="flex flex-wrap justify-between gap-x-5">
          <Link href={trophyHref(previous.kind)} className={LINK}>Previous: {previous.name}</Link>
          <Link href={trophyHref(next.kind)} className={LINK}>Next: {next.name}</Link>
        </nav>
      </div>
    </section>
  );
}
