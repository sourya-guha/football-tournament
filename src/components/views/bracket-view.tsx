"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type RefObject } from "react";
import type { Team } from "@/lib/types";
import { BracketAdvance, useOncePerEvent, type BracketMove } from "../motion";
import { Icon } from "../ui/icons";
import { formatKickoff } from "../ui/labels";
import { LiveBadge } from "../ui/live-badge";
import { teamPaint } from "../ui/team-colours";
import { TeamShirt } from "../ui/team-name";
import styles from "./bracket.module.css";
import { expectedAt, isLive, knockoutSlots, shootoutOf, teamOf, type DayData, type KnockoutSlot } from "./helpers";

const FINAL = 13;
const ABOUT: Record<number, { title: string; next: string; area: string }> = {
  10: { title: "Qualifier 1", next: "Winner goes to the Final.", area: styles.q1! },
  11: { title: "Eliminator", next: "Loser is out.", area: styles.eliminator! },
  12: { title: "Qualifier 2", next: "Winner goes to the Final.", area: styles.q2! },
  [FINAL]: { title: "Final", next: "Winner takes the cup.", area: styles.final! },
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
    return [{ id: `place-${place}-${team.id}`, to: place, from, message: `${team.name} are in ${matchId === FINAL ? "the Final" : matchId === 11 ? "the Eliminator" : ABOUT[matchId]!.title}.` }];
  });
}

/** The places filled by the latest update, and only those. */
function useNewMoves(moves: BracketMove[], epoch?: number): BracketMove[] {
  const arrived = useOncePerEvent(moves.map((m) => m.id), true, epoch);
  const [last, setLast] = useState({ arrived, ids: arrived });
  if (last.arrived !== arrived) setLast({ arrived, ids: arrived.slice(last.arrived.length) });
  return moves.filter((m) => last.ids.includes(m.id));
}

/** The four knockout matches: in order down the page on phones, left to right on laptops. Brings its own navy, edge to edge. */
export function BracketView({ teams, matches, scores, schedule, epoch }: DayData & { epoch?: number }) {
  const slots = knockoutSlots(matches, scores);
  const moves = useNewMoves(movesIn(slots, teams), epoch);
  const box = useRef<HTMLOListElement>(null);
  const lines = useLines(box);
  const seen = useSeen(box);
  return (
    <BracketAdvance moves={moves} className="night page-bleed py-6">
      <ol ref={box} className={styles.bracket}>
        {slots.map((slot) => (
          <Tie key={slot.matchId} slot={slot} teams={teams} score={scores[slot.matchId]} at={slot.match && expectedAt(slot.match, schedule)} />
        ))}
        <li role="presentation" aria-hidden className={styles.wires} data-testid="bracket-lines">
          <svg>{lines.map((d, i) => <path key={i} d={d} />)}</svg>
          <span className={styles.cover} data-seen={seen || undefined} />
        </li>
      </ol>
    </BracketAdvance>
  );
}

/**
 * The lines between the places, measured on the page because names can wrap. Offsets rather than rectangles: they
 * ignore the movement of a name on its way.
 */
function useLines(box: RefObject<HTMLOListElement | null>): string[] {
  const [lines, setLines] = useState<string[]>([]);
  useEffect(() => {
    const root = box.current;
    if (!root || typeof ResizeObserver === "undefined") return;
    const place = (name: string) => {
      const el = root.querySelector<HTMLElement>(`[data-bracket-place="${name}"]`)!;
      return { left: el.offsetLeft, right: el.offsetLeft + el.offsetWidth, top: el.offsetTop, bottom: el.offsetTop + el.offsetHeight, y: el.offsetTop + el.offsetHeight / 2 };
    };
    const measure = () => {
      const middle = (match: number) => (place(`${match}-home`).bottom + place(`${match}-away`).top) / 2;
      const line = (right: number, y: number, to: string, turn: number) => {
        const end = place(to);
        // It starts a little under the slant.
        return `M${right - 9} ${y}H${end.left - turn}V${end.y}H${end.left}`;
      };
      const [q1Home, q1Away] = [place("10-home"), place("10-away")];
      const next = [
        line(q1Home.right, q1Home.y, "13-home", 45),
        line(q1Away.right, q1Away.y, "12-home", 50),
        line(place("11-home").right, middle(11), "12-away", 50),
        line(place("12-home").right, middle(12), "13-away", 45),
      ];
      setLines((now) => (now.join() === next.join() ? now : next));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    for (const el of root.children) observer.observe(el);
    return () => observer.disconnect();
  }, [box]);
  return lines;
}

/** True once a part of it has been on the screen, and from then on. */
function useSeen(box: RefObject<HTMLElement | null>): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!box.current || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      setSeen(true);
      observer.disconnect();
    }, { threshold: 0.25 });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, [box]);
  return seen;
}

function Tie({ slot, teams, score, at }: { slot: KnockoutSlot; teams: Team[]; score: DayData["scores"][number] | undefined; at: string | null }) {
  const { title, next, area } = ABOUT[slot.matchId]!;
  const { match } = slot;
  const live = match !== null && isLive(match);
  const started = match !== null && match.status !== "scheduled";
  const final = slot.matchId === FINAL;
  const kicks = shootoutOf(score);
  const champion = final ? teamOf(teams, slot.winnerId) : null;

  const side = (which: "home" | "away") => {
    const id = which === "home" ? slot.homeTeamId : slot.awayTeamId;
    const team = teamOf(teams, id);
    const paint = teamPaint(team, team || !final ? "#0d2659" : "#f5b82e");
    return (
      // The whole place travels from the last match when a team goes through.
      <span data-bracket-place={`${slot.matchId}-${which}`} data-empty={!team || undefined} className={styles.place} style={paint.style}>
        {team && <TeamShirt team={team} ground={paint.ground} size={30} />}
        <span className="headline min-w-0 flex-1 text-[1.3125rem] leading-[1.05] break-words">{team?.name ?? (which === "home" ? slot.homeLabel : slot.awayLabel)}</span>
        {started && score && (
          <span className="flex shrink-0 items-center gap-2">
            {slot.winnerId !== null && slot.winnerId === id && <Icon name="check" size={20} title="Won" />}
            {kicks && <span className="figures text-lg"><span className="sr-only">penalties </span>({kicks[which]})</span>}
            <span className="figures text-[1.8125rem] leading-none">{score[which]}</span>
          </span>
        )}
      </span>
    );
  };

  const when = match?.status === "finished"
    ? match.walkoverWinnerId !== null ? "Walkover." : kicks ? "Decided on penalties." : "Full time."
    : !started && at ? `About ${formatKickoff(at)}.` : "";
  const body = (
    <>
      <span className="mb-2 flex min-h-7 flex-wrap items-center gap-x-3">
        <span className="headline text-[1.4375rem] underline-offset-4 group-hover:underline">{title}</span>
        {live && <LiveBadge className="text-sm" />}
      </span>
      {side("home")}
      {side("away")}
      <span className="mt-1.5 block text-muted">
        {when} {champion ? <b className="text-trophy">{champion.name} won the cup.</b> : match?.status !== "finished" && next}
      </span>
    </>
  );
  return (
    <li className={area}>
      {match
        ? <Link href={`/matches/${slot.matchId}`} className="group block">{body}</Link>
        : body}
    </li>
  );
}
