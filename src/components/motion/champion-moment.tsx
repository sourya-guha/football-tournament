"use client";

import { backOut, circOut, easeOut } from "motion";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { Player, Team } from "@/lib/types";
import { cx } from "../ui/cx";
import { Crest } from "../shell/crest";
import { PlayerAvatar } from "../ui/player-avatar";
import { Confetti } from "./confetti";
import { animate, m, useMotionValue, useMotionValueEvent, useTransform, type MotionValue } from "./m";
import { usePrefersReducedMotion } from "./reduced-motion";
import { ramp, shake } from "./timeline";
import { useLatest } from "./use-latest";

const LENGTH = 5;
const LAND = 0.55;

type SquadPlayer = Pick<Player, "id" | "name" | "photoUrl" | "jerseyNo">;

/** Dealt onto the table one by one, each at its own slight angle. */
function SquadCard({ player, index, count, t }: { player: SquadPlayer; index: number; count: number; t: MotionValue<number> }) {
  const start = 1.5 + (index / Math.max(count, 6)) * 1.3;
  const y = useTransform(t, (v) => 70 * (1 - ramp(v, start, start + 0.45, circOut)));
  const rotate = useTransform(t, (v) => (index % 2 ? 14 : -14) * (1 - ramp(v, start, start + 0.5, backOut)) + [-1.5, 1, -0.5, 2, -1][index % 5]!);
  const opacity = useTransform(t, (v) => ramp(v, start, start + 0.12));
  return (
    <m.li className="w-18 text-center" style={{ y, rotate, opacity }}>
      <Link href={`/players/${player.id}`} className="flex w-full flex-col items-center gap-1 underline-offset-4 hover:underline">
        <PlayerAvatar player={player} size={72} />
        <span className="w-full text-sm leading-4 break-words">{player.name}</span>
      </Link>
    </m.li>
  );
}

/**
 * The champions: crest, name, squad, and one burst of confetti. With `play` it takes 5 s and stays; without it the
 * finished screen shows at once, for anyone who opens the page later.
 */
export function ChampionMoment({
  team,
  players = [],
  play = true,
  onDone,
  headingLevel: Heading = "h2",
  className,
}: {
  team: Team;
  /** Cards show the jersey number when there is no photo. */
  players?: SquadPlayer[];
  play?: boolean;
  onDone?: () => void;
  headingLevel?: "h1" | "h2";
  className?: string;
}) {
  const reduced = usePrefersReducedMotion();
  const still = !play || reduced;
  const t = useMotionValue(play ? 0 : LENGTH);
  const [burst, setBurst] = useState(false);
  const done = useLatest(onDone);

  useEffect(() => {
    if (still) {
      t.jump(LENGTH);
      if (play) done.current?.();
      return;
    }
    const controls = animate(t, LENGTH, { duration: LENGTH, ease: "linear", onComplete: () => done.current?.() });
    return () => controls.stop();
  }, [still, play, t, done]);

  useMotionValueEvent(t, "change", (v) => {
    if (!still && !burst && v >= LAND && v < 1.5) setBurst(true);
  });

  const crest = {
    scale: useTransform(t, (v) => 1 + 0.7 * (1 - ramp(v, 0, LAND, circOut)) + 0.02 * shake(v, LAND, 0.35)),
    opacity: useTransform(t, (v) => ramp(v, 0, 0.25)),
  };
  const label = useTransform(t, (v) => ramp(v, 0.7, 1));
  const nameY = useTransform(t, (v) => `${105 * (1 - ramp(v, 0.85, 1.4, circOut))}%`);
  const rule = useTransform(t, (v) => ramp(v, 1.15, 1.7, easeOut));

  return (
    <section className={cx("relative flex flex-col items-center overflow-clip py-6 text-center", className)}>
      {burst && !still && <Confetti colours={["#e3ae4f", "#f9dc8f", "#b51f34", "#f8eedc", ...(team.colour ? [team.colour] : [])]} />}
      <m.div style={crest}>
        <Crest size={240} className="size-60 md:size-80" />
      </m.div>
      <m.p className="mt-3 text-lg text-dust" style={{ opacity: label }}>
        Champions of the Boots &amp; Brotherhood Cup
      </m.p>
      <Heading className="mt-1 max-w-full overflow-clip px-2 pb-1 font-display text-3xl leading-[1.05] font-bold text-gold-light md:text-[5.5rem]">
        <m.span className="block" style={{ y: nameY }}>
          {team.name}
        </m.span>
      </Heading>
      <m.span aria-hidden className="mt-3 h-0.5 w-48 bg-gold md:w-80" style={{ scaleX: rule }} />
      {players.length > 0 && (
        <ul aria-label={`${team.name} squad`} className="mt-8 flex max-w-3xl flex-wrap justify-center gap-x-4 gap-y-5">
          {players.map((player, i) => (
            <SquadCard key={player.id} player={player} index={i} count={players.length} t={t} />
          ))}
        </ul>
      )}
    </section>
  );
}
