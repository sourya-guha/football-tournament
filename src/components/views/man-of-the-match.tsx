"use client";

import Image from "next/image";
import Link from "next/link";
import { createContext, useContext, type ReactNode } from "react";
import type { Match } from "@/lib/types";
import { MEDAL } from "../awards/kinds";
import type { PublicAwards } from "../awards/types";
import { useLatestAwards } from "../awards/use-latest-awards";
import { useOncePerEvent } from "../motion";
import { cx } from "../ui/cx";
import styles from "./man-of-the-match.module.css";

const Awards = createContext<PublicAwards | null>(null);

/** The announced awards a match page was made with. Without it, the page says nothing about Man of the Match. */
export function MatchAwards({ initial, children }: { initial: PublicAwards; children: ReactNode }) {
  return <Awards value={initial}>{children}</Awards>;
}

/** After full time: who got the medal, as soon as it is announced. */
export function ManOfTheMatch({ match, className }: { match: Match; className?: string }) {
  const initial = useContext(Awards);
  // Nothing is asked for during play, so a goal doesn't cost every phone a second request.
  if (!initial || match.status !== "finished") return null;
  return <Medal match={match} initial={initial} className={className} />;
}

function Medal({ match, initial, className }: { match: Match; initial: PublicAwards; className?: string }) {
  const award = useLatestAwards(initial).awards.find((a) => a.kind === "motm" && a.matchId === match.id);
  const fresh = useOncePerEvent(award ? [award.id] : [], true).includes(award?.id ?? "");
  // Nobody played, so there may well be no award.
  if (!award && match.walkoverWinnerId !== null) return null;
  return (
    <section
      aria-labelledby="motm-title" data-testid="motm" data-fresh={fresh || undefined}
      className={cx("night mx-auto grid max-w-[45rem] grid-cols-[6rem_1fr] items-center gap-x-4 overflow-hidden rounded-card", className)}
    >
      <span className={styles.medal}>
        <Image {...MEDAL.picture} alt="" unoptimized className="h-30 w-24 object-cover" />
      </span>
      <div className="min-w-0 py-3 pr-4">
        <h2 id="motm-title" className="font-bold">Man of the Match</h2>
        <div key={award?.id} role="status" className={styles.name}>
          {award ? (
            <>
              <p className="headline text-xl break-words text-trophy">{award.winner}</p>
              {award.detail && <p className="text-muted">{award.detail}</p>}
            </>
          ) : <p className="text-muted">To be announced</p>}
        </div>
        <Link href="/awards" className="inline-flex min-h-tap items-center font-bold text-accent underline underline-offset-4">All awards</Link>
      </div>
    </section>
  );
}
