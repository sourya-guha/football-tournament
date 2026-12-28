import "server-only";
import { z } from "zod";
import { computeStandings, matchScore, playerStats, resolveBracket, unresolvedTies } from "@/lib/tournament";
import type { Match, StandingRow } from "@/lib/types";
import { loadTournament, type TournamentData } from "./data";
import { db } from "./db";
import { AppError, attempt, type ServerResult } from "./errors";
import { teamId } from "./inputs";
import { confirmBracket, recordToss } from "./matches";
import { assertRole, type AppUser } from "./roles";

type User = AppUser | null;

export interface KnockoutState {
  standings: StandingRow[];
  groupMatchesLeft: number;
  /** Ties only a coin toss can settle. One entirely below 4th place changes nothing, so it is left out. */
  ties: number[][];
  /** Top four in order, once nothing is left to decide. */
  topFour: number[] | null;
  /** `outdated`: a correction changed the top four after they were confirmed. */
  bracket: "waiting" | "ready" | "confirmed" | "outdated" | "started";
}

export function knockoutState(data: TournamentData): KnockoutState {
  const events = data.events.filter((e) => !e.voided);
  const standings = computeStandings({ ...data, events });
  const groupMatchesLeft = data.matches.filter((m) => m.stage === "group" && m.status !== "finished").length;
  const positionOf = new Map(standings.map((r) => [r.teamId, r.position]));
  const ties = groupMatchesLeft > 0 ? [] : unresolvedTies(standings).filter((tie) => tie.some((id) => positionOf.get(id)! <= 4));
  const topFour = groupMatchesLeft > 0 || ties.length > 0 ? null : standings.slice(0, 4).map((r) => r.teamId);

  const first = data.matches.filter((m) => m.stage === "q1" || m.stage === "eliminator").sort((a, b) => a.id - b.id);
  const stored = first.flatMap((m) => [m.homeTeamId, m.awayTeamId]);
  let bracket: KnockoutState["bracket"] = "waiting";
  if (first.some((m) => m.status !== "scheduled")) bracket = "started";
  else if (stored.every((id) => id !== null)) bracket = topFour?.join() === stored.join() ? "confirmed" : "outdated";
  else if (topFour) bracket = "ready";
  return { standings, groupMatchesLeft, ties, topFour, bracket };
}

/** The order always comes from the table on the server, never from the browser. */
export const confirmTopFour = (user: User): Promise<ServerResult<Match[]>> =>
  attempt(async () => {
    assertRole(user, "admin");
    const { topFour, groupMatchesLeft } = knockoutState(await loadTournament());
    if (groupMatchesLeft > 0) throw new AppError("group_stage_unfinished");
    if (!topFour) throw new AppError("toss_needed");
    const result = await confirmBracket(user, { order: topFour });
    if (!result.ok) throw new AppError(result.code);
    return result.data;
  });

const tossInput = z.object({ winningOrder: z.array(teamId).min(2).max(6) });
export const settleTie = (user: User, input: z.input<typeof tossInput>): Promise<ServerResult> =>
  attempt(async () => {
    assertRole(user, "admin");
    const { winningOrder } = tossInput.parse(input);
    const key = (ids: number[]) => [...ids].sort().join();
    const { ties } = knockoutState(await loadTournament());
    if (!ties.some((tie) => key(tie) === key(winningOrder))) throw new AppError("no_such_tie");
    const result = await recordToss(user, { winningOrder });
    if (!result.ok) throw new AppError(result.code);
    return undefined;
  });

const TABLES = {
  teams: "id", players: "id", matches: "id", lineups: "player_id", match_events: "id", gambles: "id", tiebreak_tosses: "id",
  awards: "id", gallery_photos: "id",
} as const;

/**
 * Full backup for scripts/restore-backup.mjs. Admin only: it shows that sealed gambles exist, though not what they
 * say, and holds awards that aren't announced yet.
 */
export const makeBackup = (user: User): Promise<ServerResult<Record<string, unknown>>> =>
  attempt(async () => {
    assertRole(user, "admin");
    const backup = await collectBackup();
    // The dashboard shows when the last one was saved. A backup in hand matters more than this note.
    const note = await db().from("audit_log").insert({ actor: user.id, action: "save_backup", target: "tournament" });
    if (note.error) console.error(`Could not note the backup: ${note.error.message}`);
    return backup;
  });

/** For the server itself. Check the role before giving the result to anyone. */
export async function collectBackup(): Promise<Record<string, unknown>> {
  const backup: Record<string, unknown> = {
    format: "bbc-backup-2", madeAt: new Date().toISOString(),
    about: "Pictures are listed here, but the picture files themselves are not in this backup.",
  };
  for (const [table, order] of Object.entries(TABLES)) {
    const rows: unknown[] = [];
    for (;;) {
      const { data, error } = await db().from(table).select("*").order(order).order(table === "lineups" ? "match_id" : order).range(rows.length, rows.length + 999);
      if (error) throw new Error(`Could not back up ${table}: ${error.message}`);
      rows.push(...data);
      if (data.length < 1000) break;
    }
    backup[table] = rows;
  }
  return backup;
}

/** Quoted for spreadsheets. A leading = + - @ in text would run as a formula, so it gets an apostrophe. */
const cell = (v: string | number | null) => {
  if (typeof v === "number") return String(v);
  const text = v ?? "";
  return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
};

/** Readable results for a spreadsheet: table, matches, players. */
export const makeScoresFile = (user: User): Promise<ServerResult<string>> =>
  attempt(async () => {
    assertRole(user, "admin");
    const data = await loadTournament();
    const events = data.events.filter((e) => !e.voided);
    const team = new Map(data.teams.map((t) => [t.id, t.name]));
    const nameOf = (id: number | null) => (id === null ? "" : (team.get(id) ?? ""));
    const people = new Map([...data.removedPlayers, ...data.players].map((p) => [p.id, p]));
    const rows: (string | number | null)[][] = [
      ["Table"],
      ["Position", "Team", "Played", "Won", "Drawn", "Lost", "For", "Against", "Difference", "Gamble", "Points"],
      ...knockoutState(data).standings.map((r) => [
        r.position, nameOf(r.teamId), r.played, r.won, r.drawn, r.lost, r.goalsFor, r.goalsAgainst, r.goalDifference, r.gamblePoints, r.points,
      ]),
      [],
      ["Matches"],
      ["Match", "Home", "Home goals", "Away goals", "Away", "Home penalties", "Away penalties", "Status"],
      ...data.matches.map((m) => {
        const s = matchScore(m, events);
        const played = m.status !== "scheduled";
        return [m.id, nameOf(m.homeTeamId), played ? s.home : null, played ? s.away : null, nameOf(m.awayTeamId), s.shootoutHome, s.shootoutAway,
          m.walkoverWinnerId ? "walkover" : m.status.replace("_", " ")];
      }),
      [],
      ["Players"],
      ["Player", "Team", "Goals", "Assists", "Shots", "Saves", "Fouls", "Yellow", "Red"],
      ...playerStats(events, data.matches, data.lineups, Date.now()).map((p) => {
        const who = people.get(p.playerId);
        return [who?.name ?? "", nameOf(who?.teamId ?? null), p.goals, p.assists, p.shots, p.saves, p.fouls, p.yellows, p.reds];
      }),
    ];
    // The mark at the start makes Excel read names in any language correctly.
    return "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
  });

export const currentBracket = (data: TournamentData) => {
  const events = data.events.filter((e) => !e.voided);
  return resolveBracket(computeStandings({ ...data, events }), data.matches, events);
};
