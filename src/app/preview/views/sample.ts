import { gambleStates } from "@/lib/tournament/gamble-score";
import { computeSchedule } from "@/lib/tournament/schedule";
import { matchScore } from "@/lib/tournament/score";
import { computeStandings } from "@/lib/tournament/standings";
import type { EventType, GambleRecord, LineupEntry, LiveSnapshot, Match, MatchEvent, Player, Position, Team } from "@/lib/types";
import { withNames } from "@/components/views/helpers";
import { match as makeMatch, teams as sampleTeams } from "../sample";

/* A made-up tournament, played forward to any point of the day by the real tournament logic. */

const teams: Team[] = [...sampleTeams];
const MIN = 60_000;
const ist = (time: string) => Date.parse(`2027-01-01T${time}:00+05:30`);

const PORTRAIT = (hue: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 100"><rect width="80" height="100" fill="${hue}"/><circle cx="40" cy="38" r="17" fill="#e8c9a8"/><path d="M8 100c2-28 16-38 32-38s30 10 32 38z" fill="#2b2b33"/></svg>`)}`;

/** "7 Name POS"; a star means there is a photo. NP Oh Yeah FC has no squad yet. */
const SQUADS: Record<number, string> = {
  2: "1 Rony GK, 4 Subhransu Chakraborty DEF, 5 Kaustav DEF, 7 Hridish* MID, 8 Pritam MID, 9 Akash FWD, 12 Debojyoti FWD",
  3: "1 Tridip GK, 2 Nilanjan DEF, 3 Sagnik DEF, 6 Arka* DEF, 10 Rohan DEF, 11 Ishaan FWD",
  4: "1 Bappa* GK, 3 Rick DEF, 5 Venkatanarasimharaju DEF, 7 Arjun* MID, 10 Dipto* MID, 11 Shuvo FWD, 14 Neel FWD, 21 Anirban Mukhopadhyay-Banerjee MID",
  5: "1 Sourav GK, 2 Joy DEF, 4 Sayan* DEF, 8 Imran MID, 9 Mehraj* FWD, 17 Tanmoy FWD, 18 Ayan GK",
  6: "1 Partha GK, 6 Soham* DEF, 7 Dev MID, 8 Rahul MID, 9 Kunal FWD, 10 Vikram FWD",
};

export const players: Player[] = Object.entries(SQUADS).flatMap(([teamId, list]) =>
  list.split(", ").map((text): Player => {
    const parts = text.split(" ");
    const name = parts.slice(1, -1).join(" ");
    return {
      id: `p${teamId}-${parts[0]}`, teamId: Number(teamId), jerseyNo: Number(parts[0]), position: parts.at(-1) as Position,
      name: name.replace("*", ""), photoUrl: name.endsWith("*") ? PORTRAIT(["#7d8f69", "#5b7a99", "#a0785a"][Number(parts[0]) % 3]!) : null,
      squadRole: parts[0] === "1" ? "captain" : parts[0] === "2" ? "vice" : null,
      batchYear: Number(parts[0]) % 4 === 0 ? null : 2022,
    };
  }),
);

/** "team type half m:ss jersey>related", in play order. */
const SCRIPT: Record<number, string> = {
  1: "4 possession 1 0:00; 4 goal 1 3:20 7>10; 5 possession 1 5:00; 5 goal 1 8:41 9; 4 save 1 9:02 1; 5 shot_on_target 1 9:00 8; 4 yellow 1 10:15 3; 5 sub 1 11:30 4>17; 4 foul 1 12:00 3; 4 possession 2 0:00; 4 corner 2 3:10; 4 goal 2 5:48 10; 5 save 2 7:30 1; 5 shot 2 8:12 9; 4 sub 2 9:00 11>14",
  2: "2 goal 1 1:10 9>7; 3 goal 1 6:00 11; 2 shot 1 9:30 7; 3 save 2 2:00 1; 2 goal 2 11:59 4>7; 3 yellow 2 12:30 2",
  3: "4 goal 1 0:40 11>10; 6 goal 2 4:00 9>7; 6 save 2 6:00 1; 4 yellow 2 7:00 3",
  5: "5 goal 1 2:00 9; 6 goal 1 6:30 10; 5 goal 2 3:00 9>8; 6 yellow 2 4:00 6; 6 red 2 9:00 6",
  6: "1 goal 1 5:00; 4 goal 1 7:00 7; 4 goal 1 12:10 10>7; 4 goal 2 8:00 21>10; 1 yellow 2 9:00",
  7: "2 goal 1 4:00 12; 5 own_goal 2 6:00 2; 5 goal 2 11:00 17>9",
  8: "3 goal 1 9:00 11; 6 goal 2 1:00 9; 6 penalty_goal 2 10:00 10; 3 penalty_miss 2 12:00 11",
  9: "2 goal 1 3:00 9; 2 goal 2 3:00 8>9; 1 goal 2 9:00",
  10: "4 goal 1 6:00 7>10; 2 goal 2 2:00 9; 4 goal 2 13:40 14>7",
  11: "5 goal 1 5:00 9; 6 goal 2 7:00 9>8",
  12: "2 goal 1 3:00 7; 5 goal 2 4:00 9; 5 goal 2 10:00 8>9",
  13: "4 goal 1 2:00 10; 5 goal 1 8:00 9; 4 goal 2 1:00 7>10; 5 goal 2 12:50 17>9",
};
const SHOOTOUTS: Record<number, string> = {
  11: "5+9 6+9 5-8 6+10 5+17 6-8 5+2 6-7",
  13: "4+10 5+9 4+7 5-17 4-14 5+8 4+11 5+2 4+21 5-4",
};
const KNOCKOUTS: Record<number, [number, number]> = { 10: [4, 2], 11: [5, 6], 12: [2, 5], 13: [4, 5] };
const GAMBLES: GambleRecord[] = [
  { matchId: 1, teamId: 4, openedPick: "win" },
  { matchId: 1, teamId: 5, openedPick: "win" },
  { matchId: 6, teamId: 1, openedPick: "loss" },
  { matchId: 7, teamId: 2, openedPick: "win" },
];
/** Declared a walkover, so nothing was played. */
const WALKOVER = 4;

const LONG = { halfLengthS: 1200 };
const PLAN: [time: string, home: number | null, away: number | null, patch?: Partial<Match>][] = [
  ["09:30", 4, 5], ["10:05", 2, 3], ["10:40", 4, 6], ["11:15", 1, 3], ["11:50", 6, 5], ["12:25", 1, 4], ["13:00", 2, 5],
  ["14:20", 3, 6, { breakBeforeMin: 45, breakLabel: "Lunch" }], ["14:55", 1, 2],
  ["15:50", null, null, { stage: "q1", ...LONG, breakBeforeMin: 20, breakLabel: "Break" }], ["16:39", null, null, { stage: "eliminator", ...LONG }],
  ["17:38", null, null, { stage: "q2", ...LONG, breakBeforeMin: 10 }], ["18:37", null, null, { stage: "final", ...LONG, breakBeforeMin: 10 }],
];

function eventsOf(m: Match): MatchEvent[] {
  const kickoff = (half: number) => Date.parse(half === 1 ? m.h1StartedAt! : m.h2StartedAt!);
  const id = (teamId: number, jersey: string | undefined) => (jersey ? `p${teamId}-${jersey}` : null);
  const list = (SCRIPT[m.id] ?? "").split("; ").filter(Boolean).map((text, i): MatchEvent => {
    const [t, type, h, clock, who] = text.split(" ");
    const [min, sec] = clock!.split(":").map(Number);
    const half = Number(h) as 1 | 2;
    const clockMs = (min! * 60 + sec!) * 1000;
    const [player, related] = (who ?? "").split(">");
    return {
      id: `m${m.id}-${i}`, matchId: m.id, teamId: Number(t), type: type as EventType, playerId: id(Number(t), player), relatedPlayerId: id(Number(t), related),
      half, clockMs, occurredAt: new Date(kickoff(half) + clockMs).toISOString(), voided: false,
    };
  });
  const afterFullTime = m.halfLengthS * 1000 + MIN;
  const kicks = (SHOOTOUTS[m.id] ?? "").split(" ").filter(Boolean).map((k, i): MatchEvent => ({
    id: `m${m.id}-kick-${i}`, matchId: m.id, teamId: Number(k[0]), type: k[1] === "+" ? "shootout_scored" : "shootout_missed",
    playerId: id(Number(k[0]), k.slice(2)), relatedPlayerId: null, half: 2, clockMs: afterFullTime + i * 30_000,
    occurredAt: new Date(kickoff(2) + afterFullTime + i * 30_000).toISOString(), voided: false,
  }));
  return [...list, ...kicks];
}

export interface Sample {
  snapshot: LiveSnapshot;
  events: MatchEvent[];
  lineups: LineupEntry[];
}

/** Plays the day up to `now` ("HH:MM" IST). `late` pushes every kickoff after the first back by that many minutes. */
export function tournamentAt(now: string, { late = 0, day }: { late?: number; day?: string } = {}): Sample {
  const nowMs = day ? Date.parse(day) : ist(now);
  const past = (ms: number) => ms <= nowMs;
  const iso = (ms: number) => (past(ms) ? new Date(ms).toISOString() : null);

  const matches = PLAN.map(([time, home, away, patch], i): Match => {
    const id = i + 1;
    const plannedAt = new Date(ist(time)).toISOString();
    const start = ist(time) + (id > 1 ? late : 0) * MIN;
    const known = KNOCKOUTS[id];
    // Admins confirm the top four at 15:35; later places follow from results.
    const named = known && past(id === 12 ? ist("17:30") : id === 13 ? ist("18:23") : ist("15:35"));
    const base = makeMatch({ id, plannedAt, homeTeamId: named ? known[0] : home, awayTeamId: named ? known[1] : away, ...patch });
    if (id === WALKOVER) return past(start) ? { ...base, status: "finished", walkoverWinnerId: 3, finishedAt: iso(start) } : base;
    const half = base.halfLengthS * 1000;
    const [h1End, h2Start] = [start + half + MIN, start + half + 3 * MIN];
    const h2End = h2Start + half + MIN;
    const end = h2End + (SHOOTOUTS[id] ? 6 : 0) * MIN;
    const status = past(end) ? "finished" : past(h2End) ? "penalties" : past(h2Start) ? "second_half" : past(h1End) ? "half_time" : past(start) ? "first_half" : "scheduled";
    return {
      ...base, status, h1StartedAt: iso(start), h1EndedAt: iso(h1End), h2StartedAt: iso(h2Start), h2EndedAt: iso(h2End), finishedAt: iso(end),
      h1StoppageS: past(start + half - MIN) ? 60 : 0, h2StoppageS: past(h2Start + half - MIN) ? 60 : 0,
    };
  });

  const events = matches
    .filter((m) => m.h1StartedAt)
    .flatMap((m) => eventsOf({ ...m, h2StartedAt: m.h2StartedAt ?? new Date(nowMs + MIN).toISOString() }))
    .filter((e) => past(Date.parse(e.occurredAt)));
  const lineups = matches.filter((m) => m.h1StartedAt).flatMap((m) =>
    [m.homeTeamId, m.awayTeamId].flatMap((teamId) =>
      players.filter((p) => p.teamId === teamId).map((p, i): LineupEntry => ({ matchId: m.id, teamId: p.teamId, playerId: p.id, isStarter: i < 6, isKeeper: i === 0 })),
    ),
  );

  const statusOf = (id: number) => matches[id - 1]!.status;
  const openedGambles = GAMBLES.filter((g) => !["scheduled", "first_half"].includes(statusOf(g.matchId))).map((g) => ({
    matchId: g.matchId, teamId: g.teamId, pick: g.openedPick!, openedAt: matches[g.matchId - 1]!.h1EndedAt!,
  }));
  const current = matches.find((m) => m.status !== "scheduled" && m.status !== "finished") ?? matches.findLast((m) => m.status === "finished");
  const snapshot: LiveSnapshot = {
    serverNow: new Date(nowMs).toISOString(),
    teams,
    matches,
    scores: Object.fromEntries(matches.filter((m) => m.status !== "scheduled").map((m) => [m.id, matchScore(m, events)])),
    schedule: computeSchedule(matches, nowMs),
    standings: computeStandings({ teams, matches, events, gambles: GAMBLES.filter((g) => statusOf(g.matchId) === "finished"), tosses: [] }),
    current: current ? { matchId: current.id, events: withNames(events.filter((e) => e.matchId === current.id), players) } : null,
    openedGambles,
    gambles: gambleStates({ teams, matches, events, gambles: GAMBLES.filter((g) => statusOf(g.matchId) === "finished"), openedGambles, gambledTeamIds: GAMBLES.map((g) => g.teamId) }),
  };
  return { snapshot, events, lineups };
}
