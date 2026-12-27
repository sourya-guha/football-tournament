"use client";

import Link from "next/link";
import { Fragment, useId, useState } from "react";
import type { StandingRow, Team } from "@/lib/types";
import { cx } from "./cx";
import { Icon } from "./icons";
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
  { key: "gamble", short: "Gamble", full: "Gamble points", value: (r) => signed(r.gamblePoints), phone: true },
];

/** Rows carry data-team-id so position changes can be animated. */
export function StandingsTable({
  rows,
  teams,
  caption = "Table",
  linkTeams = true,
}: {
  rows: StandingRow[];
  teams: Team[];
  /** Read out by screen readers; put a visible heading above if the page needs one. */
  caption?: string;
  linkTeams?: boolean;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const id = useId();
  const byId = new Map(teams.map((t) => [t.id, t]));
  const notes = tieBreakNotes(rows, (teamId) => byId.get(teamId)?.name ?? "Unknown team");
  const cell = "px-1.5 py-2 text-right md:px-3";

  return (
    <div>
      <table className="w-full border-collapse bg-cloth">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="text-sm text-dust">
            <th scope="col" className="w-9 py-2 pl-3 text-left font-normal md:w-12 md:pl-4">
              <span className="sr-only">Position</span>
            </th>
            <th scope="col" className="py-2 text-left font-normal">
              Team
            </th>
            {COLUMNS.map((c) => (
              <th key={c.key} scope="col" className={cx(cell, "font-normal", !c.phone && "hidden md:table-cell")}>
                {c.short === "Gamble" ? c.short : <abbr title={c.full} className="no-underline">{c.short}</abbr>}
              </th>
            ))}
            <th scope="col" className="py-2 pr-3 pl-1.5 text-right font-normal md:pr-4 md:pl-3">
              <abbr title="Points" className="no-underline">Pts</abbr>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => {
            const team = byId.get(row.teamId);
            if (!team) return null;
            const expanded = open === row.teamId;
            const detailId = `${id}-${row.teamId}`;
            return (
              <Fragment key={row.teamId}>
                <tr
                  data-team-id={row.teamId}
                  onClick={() => setOpen(expanded ? null : row.teamId)}
                  className={cx(
                    "h-12 cursor-pointer md:h-13 md:cursor-auto",
                    i === QUALIFIERS ? "border-t-2 border-gold" : i > 0 && "border-t border-ground",
                    expanded && "bg-cloth-raised md:bg-transparent",
                  )}
                >
                  <td className={cx("figures pl-3 text-lg md:pl-4", i >= QUALIFIERS && "text-dust")}>{row.position}</td>
                  <th scope="row" className="text-left font-semibold">
                    {/* The press bubbles to the row, so the whole row works as one target. */}
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-controls={expanded ? detailId : undefined}
                      className="flex min-h-tap w-full items-center gap-2 text-left md:hidden"
                    >
                      <TeamShirt team={team} />
                      <span className="min-w-0 leading-5">{team.shortName}</span>
                      <Icon name="chevron" size={16} className={cx("text-dust transition-transform", expanded && "rotate-180")} />
                    </button>
                    <span className="hidden items-center gap-3 md:flex">
                      <TeamShirt team={team} />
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
                    <td key={c.key} className={cx(cell, "figures text-lg", !c.phone && "hidden md:table-cell")}>
                      {c.value(row)}
                    </td>
                  ))}
                  <td className={cx("figures py-2 pr-3 pl-1.5 text-right text-xl md:pr-4 md:pl-3", i === 0 && row.played > 0 && "text-gold")}>
                    {row.points < 0 ? signed(row.points) : row.points}
                  </td>
                </tr>
                {expanded && (
                  <tr id={detailId} className="bg-cloth-raised md:hidden">
                    <td />
                    <td colSpan={5} className="pr-3 pb-3">
                      <dl className="flex justify-between gap-2">
                        {COLUMNS.filter((c) => !c.phone).map((c) => (
                          <div key={c.key}>
                            <dt className="text-sm text-dust">
                              <span aria-hidden>{c.short}</span>
                              <span className="sr-only">{c.full}</span>
                            </dt>
                            <dd className="figures text-lg">{c.value(row)}</dd>
                          </div>
                        ))}
                      </dl>
                      {linkTeams && (
                        <Link href={`/teams/${team.id}`} className="mt-1 inline-flex min-h-tap items-center underline underline-offset-4">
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
      <div className="mt-3 flex max-w-prose flex-col gap-1 text-sm text-dust">
        <p className="flex items-center gap-2">
          <span aria-hidden className="h-0.5 w-4 shrink-0 bg-gold" />
          The top 4 go through to the knockouts.
        </p>
        {notes.map((n) => (
          <p key={n}>{n}</p>
        ))}
      </div>
    </div>
  );
}
