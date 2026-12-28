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
 * The points table, on white unless `glass`. Position on the team's colour, and a blue line under the top 4.
 * Phones show P, GD and points; tapping a row shows the rest. Rows carry data-team-id so changes can be animated.
 */
export function StandingsTable({
  rows,
  teams,
  form,
  heading,
  caption = "Points table",
  linkTeams = true,
  glass = false,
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
  /** See-through navy, for standing on a picture. */
  glass?: boolean;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const id = useId();
  const byId = new Map(teams.map((t) => [t.id, t]));
  const notes = tieBreakNotes(rows, (teamId) => byId.get(teamId)?.name ?? "Unknown team");
  const cell = "px-1.5 text-right md:px-3";
  const title = "py-1 text-sm font-semibold text-muted";

  return (
    <div className={cx("overflow-hidden rounded-card pt-3 shadow-card outline outline-line md:pt-4", glass ? "bg-[#06163abf]" : "day")}>
      {heading && <div className="px-4 pb-1 font-headline text-section font-extrabold md:pb-2">{heading}</div>}
      <table className="w-full border-collapse">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            <th scope="col" className="w-12 p-0 md:w-14">
              <span className="sr-only">Position</span>
            </th>
            <th scope="col" className={cx(title, "w-full px-1.5 text-left md:w-auto")}>Team</th>
            {COLUMNS.map((c) => (
              <th key={c.key} scope="col" className={cx(title, cell, !c.phone && LAPTOP)}>
                <abbr title={c.full} className="no-underline">{c.short}</abbr>
              </th>
            ))}
            {form && <th scope="col" className={cx(title, cell, LAPTOP)}>Form</th>}
            <th scope="col" className={cx(title, cell, LAPTOP)}>Gamble</th>
            <th scope="col" className={cx(title, "pr-4 pl-1.5 text-right md:pl-3")}>
              <abbr title="Points" className="no-underline">Pts</abbr>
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
                  className={cx("h-12 cursor-pointer md:h-13 md:cursor-auto", i === QUALIFIERS ? "border-t-4 border-royal" : "border-t border-line")}
                >
                  <td className="h-px p-0">
                    <span
                      className={cx(
                        "figures grid h-full min-h-12 w-11 place-items-center bg-team text-[1.6875rem] leading-none font-black text-team-ink [clip-path:polygon(0_0,100%_0,82%_100%,0_100%)] md:min-h-13 md:w-12",
                        paint.pale && "inset-ring-2 inset-ring-line",
                      )}
                    >
                      {row.position}
                    </span>
                  </td>
                  <th scope="row" className={cx(
                    "bg-linear-to-r px-1.5 text-left font-bold",
                    glass ? "from-[color-mix(in_srgb,var(--team)_38%,transparent)] to-transparent" : "from-[color-mix(in_srgb,var(--team)_20%,#fff)] to-white",
                  )}>
                    {/* The press bubbles to the row, so the whole row works as one target. */}
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-controls={expanded ? detailId : undefined}
                      className="flex min-h-tap w-full items-center gap-2 text-left -outline-offset-3 md:hidden"
                    >
                      <TeamShirt team={team} size={26} />
                      <span className="min-w-0 leading-5">{team.name}</span>
                      <Icon name="chevron" size={16} className={cx("-ml-1 text-muted transition-transform", expanded && "rotate-180")} />
                    </button>
                    <span className="hidden items-center gap-2 md:flex">
                      <TeamShirt team={team} size={26} />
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
                    <td key={c.key} className={cx(cell, "figures text-lg", !c.phone && LAPTOP)}>
                      {c.value(row)}
                    </td>
                  ))}
                  {form && <td className={cx(cell, LAPTOP)}><FormMarks form={form[row.teamId] ?? []} /></td>}
                  <td className={cx(cell, "figures text-lg", LAPTOP)}>{signed(row.gamblePoints)}</td>
                  <td className="figures pr-4 pl-1.5 text-right text-[1.8125rem] leading-none font-black md:pl-3">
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
      <div className="flex flex-col gap-1 border-t border-line px-4 py-3 text-sm text-muted">
        <p>Top 4 go to the knockouts. Win 4, draw 2, loss 0, plus gamble points.</p>
        {notes.map((n) => (
          <p key={n}>{n}</p>
        ))}
      </div>
    </div>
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
