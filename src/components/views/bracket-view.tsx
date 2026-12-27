"use client";

import Link from "next/link";
import { useState } from "react";
import type { Team } from "@/lib/types";
import { BracketAdvance, useOncePerEvent, type BracketMove } from "../motion";
import { cx } from "../ui/cx";
import { Icon } from "../ui/icons";
import { formatKickoff } from "../ui/labels";
import { LiveBadge } from "../ui/live-badge";
import { TeamName } from "../ui/team-name";
import styles from "./bracket.module.css";
import { expectedAt, isLive, knockoutSlots, shootoutOf, teamOf, type DayData, type KnockoutSlot } from "./helpers";

const ABOUT: Record<number, { title: string; next: string; area: string }> = {
  10: { title: "Qualifier 1", next: "Winner to the Final, loser to Qualifier 2", area: styles.q1! },
  11: { title: "Eliminator", next: "Winner to Qualifier 2, loser is out", area: styles.eliminator! },
  12: { title: "Qualifier 2", next: "Winner to the Final, loser is out", area: styles.q2! },
  13: { title: "Final", next: "Winner takes the cup", area: styles.final! },
};

/** Every team that has a place, with where it came from. */
function movesIn(slots: KnockoutSlot[], teams: Team[]): BracketMove[] {
  const sides = slots.flatMap(({ matchId, homeTeamId, awayTeamId }) => [
    { matchId, place: `${matchId}-home`, teamId: homeTeamId },
    { matchId, place: `${matchId}-away`, teamId: awayTeamId },
  ]);
  return sides.flatMap(({ matchId, place, teamId }) => {
    const team = teamOf(teams, teamId);
    if (!team) return [];
    const from = sides.filter((s) => s.teamId === teamId && s.matchId < matchId).at(-1)?.place;
    return [{ id: `place-${place}-${team.id}`, to: place, from, message: `${team.name} are in ${matchId === 13 ? "the Final" : matchId === 11 ? "the Eliminator" : ABOUT[matchId]!.title}.` }];
  });
}

/** The places filled by the latest update, and only those. */
function useNewMoves(moves: BracketMove[], epoch?: number): BracketMove[] {
  const arrived = useOncePerEvent(moves.map((m) => m.id), true, epoch);
  const [last, setLast] = useState({ arrived, ids: arrived });
  if (last.arrived !== arrived) setLast({ arrived, ids: arrived.slice(last.arrived.length) });
  return moves.filter((m) => last.ids.includes(m.id));
}

/** The four knockout matches: a path down the page on phones, left to right on laptops. */
export function BracketView({ teams, matches, scores, schedule, epoch }: DayData & { epoch?: number }) {
  const slots = knockoutSlots(matches, scores);
  const moves = useNewMoves(movesIn(slots, teams), epoch);
  return (
    <BracketAdvance moves={moves}>
      <ol className={styles.bracket}>
        {slots.map((slot) => (
          <Tie key={slot.matchId} slot={slot} teams={teams} score={scores[slot.matchId]} at={slot.match && expectedAt(slot.match, schedule)} />
        ))}
      </ol>
    </BracketAdvance>
  );
}

function Tie({ slot, teams, score, at }: { slot: KnockoutSlot; teams: Team[]; score: DayData["scores"][number] | undefined; at: string | null }) {
  const { title, next, area } = ABOUT[slot.matchId]!;
  const { match } = slot;
  const started = match !== null && match.status !== "scheduled";
  const final = slot.matchId === 13;
  const kicks = shootoutOf(score);

  const side = (which: "home" | "away") => {
    const id = which === "home" ? slot.homeTeamId : slot.awayTeamId;
    const won = slot.winnerId !== null && slot.winnerId === id;
    const lost = slot.winnerId !== null && !won;
    return (
      <span
        className={cx("flex min-h-10 items-center justify-between gap-3", lost && "text-dust", won && "font-semibold", won && final && "text-gold")}
      >
        {/* A team's name travels into this place when it qualifies. */}
        <span data-bracket-place={`${slot.matchId}-${which}`} className="min-w-0">
          <TeamName team={teamOf(teams, id)} placeholder={which === "home" ? slot.homeLabel : slot.awayLabel} className={final ? "font-display text-lg font-semibold" : ""} />
        </span>
        {started && score && (
          <span className="flex shrink-0 items-center gap-2">
            {won && <Icon name="check" size={18} title="Won" />}
            {kicks && <span className="figures text-sm text-dust"><span className="sr-only">penalties </span>({kicks[which]})</span>}
            <span className="figures text-xl">{score[which]}</span>
          </span>
        )}
      </span>
    );
  };

  const ground = final ? "bg-cloth-raised" : match && isLive(match) ? "bg-cloth" : "min-[60rem]:bg-cloth";
  const body = (
    <>
      <span className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className={cx("font-display font-semibold", final ? "text-xl" : "text-lg")}>{title}</span>
        {match && isLive(match) ? (
          <LiveBadge className="text-sm" />
        ) : (
          <span className="text-sm text-dust">
            {match?.status === "finished"
              ? match.walkoverWinnerId !== null ? "Walkover" : kicks ? "Penalties" : "Full time"
              : at && `About ${formatKickoff(at)}`}
          </span>
        )}
      </span>
      <span className="mt-1 flex flex-col divide-y divide-dust/25">
        {side("home")}
        {side("away")}
      </span>
      <span className="mt-1 block text-sm text-dust">{next}</span>
    </>
  );
  return (
    <li className={cx(styles.tie, area)}>
      {match ? (
        <Link href={`/matches/${slot.matchId}`} className={cx("block px-3 py-3 transition-colors hover:bg-cloth-raised", ground)}>{body}</Link>
      ) : (
        <div className={cx("px-3 py-3", ground)}>{body}</div>
      )}
    </li>
  );
}
