"use client";

import Link from "next/link";
import { Fragment, useId, useState, type ReactNode } from "react";
import type { StandingRow, Team } from "@/lib/types";
import { cx } from "./cx";
import { FormMarks, type FormResult } from "./form-marks";
import { Icon } from "./icons";
import { teamPaint } from "./team-colours";
import { TeamShirt } from "./team-name";

const QUALIFIERS = 4;

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `\u2212${-n}` : "0");

const REASONS = {
  head_to_head: "because they won when the two met",
  goal_difference: "on goal difference",
  goals_for: "on goals scored",
  cards: "with fewer cards",
  coin_toss: "on a coin toss",
} as const;

/** One sentence for each pair separated by a tie-break. Teams yet to play are level by default, so say nothing. */
export function tieBreakNotes(rows: StandingRow[], teamName: (id: number) => string): string[] {
  const notes: string[] = [];
  for (let i = 0; i < rows.length - 1; i++) {
    const row = rows[i]!;
    const next = rows[i + 1]!;
    if (!row.tieBreak || (row.played === 0 && next.played === 0)) continue;
    if (row.tieBreak !== "unresolved") {
      notes.push(`${teamName(row.teamId)} are ahead of ${teamName(next.teamId)} ${REASONS[row.tieBreak]}.`);
      continue;
    }
    // Everyone in one unresolved tie shares a single note.
    const tied = [row.teamId];
    while (rows[i]?.tieBreak === "unresolved" && rows[i + 1]) tied.push(rows[++i]!.teamId);
    i--; // the last team may be tied with the next one for another reason
    const names = tied.map(teamName);
    notes.push(`${names.slice(0, -1).join(", ")} and ${names.at(-1)} can't be separated yet. If they finish level, a coin toss decides.`);
  }
  return notes;
}

type Column = { key: string; short: string; full: string; value: (r: StandingRow) => string | number; phone: boolean };

const COLUMNS: Column[] = [
  { key: "p", short: "P", full: "Played", value: (r) => r.played, phone: true },
  { key: "w", short: "W", full: "Won", value: (r) => r.won, phone: false },
  { key: "d", short: "D", full: "Drawn", value: (r) => r.drawn, phone: false },
  { key: "l", short: "L", full: "Lost", value: (r) => r.lost, phone: false },
  { key: "gf", short: "GF", full: "Goals for", value: (r) => r.goalsFor, phone: false },
  { key: "ga", short: "GA", full: "Goals against", value: (r) => r.goalsAgainst, phone: false },
  { key: "gd", short: "GD", full: "Goal difference", value: (r) => signed(r.goalDifference), phone: true },
];
const LAPTOP = "hidden md:table-cell";

/**
 * The points table, on white. Position on the team's colour, and a blue line under the top 4. `board` is the Table
 * page's larger version, whose notes stand below it instead of inside.
 * Phones show P, GD and points; tapping a row shows the rest. Rows carry data-team-id so changes can be animated.
 */
export function StandingsTable({
  rows,
  teams,
  form,
  heading,
  caption = "Points table",
  linkTeams = true,
  board = false,
  children,
}: {
  rows: StandingRow[];
  teams: Team[];
  /** Each team's results so far, oldest first. Without it there is no Form column. */
  form?: Record<number, FormResult[]>;
  /** A visible title inside the card. Pass the heading element, so its level suits the page. */
  heading?: ReactNode;
  /** Read out by screen readers. */
  caption?: string;
  linkTeams?: boolean;
  /** Larger, with a navy top row and points column. */
  board?: boolean;
  /** More notes under a `board`. */
  children?: ReactNode;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const id = useId();
  const byId = new Map(teams.map((t) => [t.id, t]));
  const notes = tieBreakNotes(rows, (teamId) => byId.get(teamId)?.name ?? "Unknown team");
  const cell = board ? "px-1.5 text-center md:px-2" : "px-1.5 text-right md:px-3";
  const title = board ? "bg-navy py-2.5 text-[0.9375rem] font-bold text-white md:text-base" : "py-1 text-sm font-semibold text-muted";
  const figure = board ? "figures text-[1.4375rem] leading-none md:text-[1.6875rem]" : "figures text-lg";

  const card = (
    <div className={cx("day overflow-hidden", board ? "rounded-[10px] shadow-[0_6px_16px_#01040e99] ring-3 ring-white" : "rounded-card pt-3 shadow-card outline outline-line md:pt-4")}>
      {heading && <div className="px-4 pb-1 font-headline text-section font-extrabold md:pb-2">{heading}</div>}
      <table className="w-full border-collapse">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col" className={cx("w-12 p-0", board ? "bg-navy md:w-16" : "md:w-14")}>
              <span className="sr-only">Position</span>
            </th>
            <th scope="col" className={cx(title, "w-full text-left md:w-auto", board ? "pr-1 pl-3 md:pl-3.5" : "px-1.5")}>Team</th>
            {COLUMNS.map((c) => (
              <th key={c.key} scope="col" className={cx(title, cell, !c.phone && LAPTOP)}>
                <abbr title={c.full} className="no-underline">{c.short}</abbr>
              </th>
            ))}
            {form && <th scope="col" className={cx(title, cell, LAPTOP)}>Form</th>}
            <th scope="col" className={cx(title, cell, LAPTOP)}>Gamble</th>
            <th scope="col" className={cx(title, board ? "px-2 text-center md:px-3" : "pr-4 pl-1.5 text-right md:pl-3")}>
              <abbr title="Points" className={cx("no-underline", board && "md:hidden")}>Pts</abbr>
              {board && <span className="hidden md:inline">Points</span>}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => {
            const team = byId.get(row.teamId);
            if (!team) return null;
            const paint = teamPaint(team);
            const expanded = open === row.teamId;
            const detailId = `${id}-${row.teamId}`;
            return (
              <Fragment key={row.teamId}>
                <tr
                  data-team-id={row.teamId}
                  data-cut={i === QUALIFIERS || undefined}
                  onClick={() => setOpen(expanded ? null : row.teamId)}
                  style={paint.style}
                  className={cx("cursor-pointer md:cursor-auto", board ? "h-13.5" : "h-12 md:h-13", i === QUALIFIERS ? "border-t-4 border-royal" : "border-t border-line")}
                >
                  <td className="h-px p-0">
                    <span
                      className={cx(
                        "figures grid h-full place-items-center bg-team leading-none font-black text-team-ink",
                        board
                          ? "min-h-13.5 w-12 text-[1.875rem] md:w-16 md:text-[2.125rem]"
                          : "min-h-12 w-11 text-[1.6875rem] [clip-path:polygon(0_0,100%_0,82%_100%,0_100%)] md:min-h-13 md:w-12",
                        paint.pale && !board && "inset-ring-2 inset-ring-line",
                      )}
                    >
                      {row.position}
                    </span>
                  </td>
                  <th scope="row" className={cx(
                    "text-left font-bold",
                    board ? "pr-1 pl-3 text-[1.0625rem] md:pl-3.5 md:text-[1.5rem]" : "bg-linear-to-r from-[color-mix(in_srgb,var(--team)_20%,#fff)] to-white px-1.5",
                  )}>
                    {/* The press bubbles to the row, so the whole row works as one target. */}
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-controls={expanded ? detailId : undefined}
                      className="flex min-h-tap w-full items-center gap-2 text-left -outline-offset-3 md:hidden"
                    >
                      {!board && <TeamShirt team={team} size={26} />}
                      <span className="min-w-0 leading-5">{team.name}</span>
                      <Icon name="chevron" size={16} className={cx("-ml-1 text-muted transition-transform", expanded && "rotate-180")} />
                    </button>
                    <span className="hidden items-center gap-2 md:flex">
                      {!board && <TeamShirt team={team} size={26} />}
                      {linkTeams ? (
                        <Link href={`/teams/${team.id}`} className="inline-flex min-h-tap items-center underline-offset-4 hover:underline">
                          {team.name}
                        </Link>
                      ) : (
                        team.name
                      )}
                    </span>
                  </th>
                  {COLUMNS.map((c) => (
                    <td key={c.key} className={cx(cell, figure, !c.phone && LAPTOP)}>
                      {c.value(row)}
                    </td>
                  ))}
                  {form && <td className={cx(cell, LAPTOP)}><div className={cx(board && "flex justify-center")}><FormMarks form={form[row.teamId] ?? []} /></div></td>}
                  <td className={cx(cell, figure, LAPTOP)}>{signed(row.gamblePoints)}</td>
                  <td className={cx("figures leading-none font-black", board ? "bg-navy px-2 text-center text-[2.125rem] text-white md:text-[2.5rem]" : "pr-4 pl-1.5 text-right text-[1.8125rem] md:pl-3")}>
                    {row.points < 0 ? signed(row.points) : row.points}
                  </td>
                </tr>
                {expanded && (
                  <tr id={detailId} className="md:hidden">
                    <td />
                    <td colSpan={4} className="pt-1 pr-4 pb-2 pl-1.5">
                      <dl className="flex flex-wrap justify-between gap-x-3 gap-y-1">
                        {COLUMNS.filter((c) => !c.phone).map((c) => (
                          <Detail key={c.key} short={c.short} full={c.full}>{c.value(row)}</Detail>
                        ))}
                        <Detail short="Gamble">{signed(row.gamblePoints)}</Detail>
                        {form && <Detail short="Form"><FormMarks form={form[row.teamId] ?? []} /></Detail>}
                      </dl>
                      {linkTeams && (
                        <Link href={`/teams/${team.id}`} className="mt-1 inline-flex min-h-tap items-center font-bold text-accent underline underline-offset-4">
                          See {team.name}
                        </Link>
                      )}
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
      {!board && (
        <div className="flex flex-col gap-1 border-t border-line px-4 py-3 text-sm text-muted">
          <p>Top 4 go to the knockouts. Win 4, draw 2, loss 0, plus gamble points.</p>
          {notes.map((n) => <p key={n}>{n}</p>)}
        </div>
      )}
    </div>
  );
  if (!board) return card;
  return (
    <>
      {card}
      <div className="mt-4 flex flex-col gap-1 px-1 md:mt-6 md:rounded-[8px] md:bg-navy md:px-4 md:py-2.5">
        <div className="flex flex-col justify-between gap-x-8 gap-y-1 md:flex-row">
          <p className="flex items-center gap-2.5"><span aria-hidden className="h-1.5 w-7 bg-[#5b93ff]" />Top 4 go to the knockouts</p>
          <p>Win 4, draw 2, loss 0, plus gamble points.</p>
        </div>
        {notes.map((n) => <p key={n}>{n}</p>)}
        {children}
      </div>
    </>
  );
}

function Detail({ short, full, children }: { short: string; full?: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-muted">
        {full ? <><span aria-hidden>{short}</span><span className="sr-only">{full}</span></> : short}
      </dt>
      <dd className="figures text-lg">{children}</dd>
    </div>
  );
}
