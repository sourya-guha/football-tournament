"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { AwardKind } from "@/lib/types";
import { useOncePerEvent } from "../motion/use-once-per-event";
import { trophyHref } from "../trophies/order";
import { cx } from "../ui/cx";
import { AwardButton } from "./award-button";
import styles from "./awards.module.css";
import { CUPS, MEDAL, TROPHIES, type AwardInfo } from "./kinds";
import { TrophyCard } from "./trophy-card";
import type { PickedAward, PublicAwards } from "./types";
import { useLatestAwards } from "./use-latest-awards";

const WIDE = "mx-auto w-full max-w-[74.5rem] px-4";
const TITLE = "font-headline leading-[1.02] font-extrabold";

/** `picked` is for admins only, and turns on the controls. Everyone else gets null. */
export function AwardsView({ initial, picked }: { initial: PublicAwards; picked: PickedAward[] | null }) {
  const { awards, matches } = useLatestAwards(initial);
  const fresh = useOncePerEvent(awards.map((a) => a.id), true);
  const router = useRouter();
  const given = (kind: AwardKind, matchId: number | null = null) => awards.find((a) => a.kind === kind && a.matchId === matchId);
  const news = awards.filter((a) => fresh.includes(a.id));

  const admin = (info: AwardInfo, onNavy: boolean, match?: PublicAwards["matches"][number]) => {
    if (!picked || (match && !match.finished)) return null;
    const choice = picked.find((p) => p.kind === info.kind && p.matchId === (match?.id ?? null));
    return (
      <div className={cx("flex flex-wrap items-center gap-x-3 gap-y-1", match ? "col-span-full py-2" : "pt-2")}>
        <AwardButton
          kind={info.kind} matchId={match?.id} about={match?.label} onSaved={() => router.refresh()}
          className={cx("press min-h-tap rounded-[6px] px-4 font-bold", onNavy ? "bg-lime text-navy outline-lime" : "bg-royal text-white outline-royal")}
        >
          {choice ? "Change" : "Choose"}<span className="sr-only"> {match ? `${info.name}, ${match.label}` : info.name}</span>
        </AwardButton>
        {choice && !choice.announced && <p className="min-w-0 text-sm">Not announced: <b>{choice.winner}</b></p>}
      </div>
    );
  };
  const card = (info: AwardInfo, big: boolean) => {
    const award = given(info.kind);
    return (
      <TrophyCard key={info.kind} info={info} award={award} big={big} fresh={!!award && fresh.includes(award.id)}>{admin(info, true)}</TrophyCard>
    );
  };

  return (
    <div className="bg-white text-ink">
      <p role="status" className="sr-only">
        {news.map((a) => `${[...CUPS, ...TROPHIES, MEDAL].find((i) => i.kind === a.kind)!.name}: ${a.winner}.`).join(" ")}
      </p>
      <header className={cx(styles.hero, "text-white")}>
        <i aria-hidden className={styles.beam} />
        <i aria-hidden className={cx(styles.beam, styles.right)} />
        <div className={cx(WIDE, "py-[clamp(1.75rem,6vw,4rem)]")}>
          <h1 className={cx(TITLE, "text-[clamp(2.5rem,7vw,4.5rem)]")}>Awards</h1>
          <p className="mt-2 max-w-[48ch] text-lg">Eight honours for Season 1, announced through the day.</p>
          <p className="mt-1.5 font-semibold text-on-navy">An initiative of MB22 Batch, RKMV</p>
        </div>
      </header>
      <section aria-label="Trophies" className="-mt-px night pb-[clamp(2.5rem,7vw,5rem)]">
        <div className={WIDE}>
          <div className="mb-5 grid gap-5 md:grid-cols-[7fr_5fr]">{CUPS.map((info) => card(info, true))}</div>
          <div className={styles.five}>{TROPHIES.map((info) => card(info, false))}</div>
        </div>
      </section>
      <section aria-labelledby="motm" className={cx(WIDE, "py-[clamp(2.5rem,7vw,5rem)]")}>
        <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6">
          <div>
            <h2 id="motm" className={cx(TITLE, "text-[clamp(1.9375rem,4.4vw,2.875rem)]")}>Man of the Match</h2>
            <p className="text-muted">One for every match, {matches.length} in all.</p>
          </div>
          <Link href={trophyHref("motm")} className="inline-flex min-h-tap items-center font-bold text-accent underline underline-offset-4">Open the medal in 3D</Link>
        </div>
        <ul className="grid gap-x-10 md:grid-cols-2">
          {matches.map((m) => {
            const award = given("motm", m.id);
            return (
              <li key={m.id} data-testid={`motm-${m.id}`} data-fresh={(award && fresh.includes(award.id)) || undefined}
                className="grid grid-cols-[3.25rem_1fr_auto] content-center items-center gap-x-3 border-b border-line py-1">
                <Image {...MEDAL.picture} alt="" unoptimized className="h-15 w-13 rounded-[4px] object-cover" />
                <div className="min-w-0">
                  <p key={award?.id} className={cx("font-bold", award && styles.name)}>{award?.winner ?? "To be announced"}</p>
                  <p className="text-muted">{m.label}: {m.teams}</p>
                </div>
                <p className="font-headline text-xl font-extrabold tabular-nums">{m.score}</p>
                {admin(MEDAL, false, m)}
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
