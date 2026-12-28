import type { EventType, Match, OpenedGamble, StandingRow, Team } from "@/lib/types";
import type { RailEvent } from "@/components/rail";

const team = (id: number, name: string, shortName: string, group: "A" | "B", captainName: string, colour: string | null = null): Team => ({
  id, name, shortName, group, captainName, colour, posterHidden: false,
});

export const teams = [
  team(1, "NP Oh Yeah FC", "NP Oh Yeah", "A", "Debu", "#15171C"),
  team(2, "Khela Hobe Syndicate", "Khela Hobe", "A", "Hridish", "#D81F2A"),
  team(3, "Revengers FC", "Revengers", "A", "Tridip", "#FFD21F"),
  team(4, "Inter Mommy", "Inter Mommy", "B", "Dipto", "#FFFFFF"),
  team(5, "Gooners FC", "Gooners", "B", "Mehraj", "#1F3FB8"),
  team(6, "Comeback 11", "Comeback 11", "B", "Soham", "#5BC4F5"),
] as const satisfies Team[];

const start = Date.parse("2027-01-01T04:00:00Z");
export const at = (min: number) => new Date(start + min * 60_000).toISOString();

export function match(patch: Partial<Match> = {}): Match {
  return {
    id: 1, stage: "group", homeTeamId: 4, awayTeamId: 5, status: "scheduled", plannedAt: at(0), delayMin: 0, breakBeforeMin: 0,
    breakLabel: null, halfLengthS: 780, h1StartedAt: null, h1EndedAt: null, h2StartedAt: null, h2EndedAt: null, goldenStartedAt: null, goldenEndedAt: null, finishedAt: null,
    h1StoppageS: 0, h2StoppageS: 0, walkoverWinnerId: null, version: 1, ...patch,
  };
}

let n = 0;
/** clock is "m:ss" within the half. */
export function event(type: EventType, teamId: number, half: 1 | 2, clock: string, playerName: string | null = null, relatedPlayerName: string | null = null): RailEvent {
  const [m = 0, s = 0] = clock.split(":").map(Number);
  return {
    id: `sample-${n++}`, matchId: 1, teamId, type, playerId: playerName, relatedPlayerId: relatedPlayerName, half,
    clockMs: (m * 60 + s) * 1000, occurredAt: at((half - 1) * 15 + m), voided: false, playerName, relatedPlayerName,
  };
}

export const usualEvents: RailEvent[] = [
  event("goal", 4, 1, "3:20", "Arjun", "Dipto"),
  event("goal", 5, 1, "8:41", "Mehraj"),
  event("save", 4, 1, "9:02", "Bappa"),
  event("yellow", 4, 1, "10:15", "Rick"),
  event("sub", 5, 1, "11:30", "Sayan", "Joy"),
  event("goal", 4, 2, "5:48", "Dipto"),
];

export const crowdedEvents: RailEvent[] = [
  event("goal", 4, 1, "0:12", "Arjun"),
  event("yellow", 4, 1, "6:02", "Rick"),
  event("red", 4, 1, "6:05", "Bappa"),
  event("penalty_goal", 5, 1, "6:50", "Mehraj"),
  event("yellow", 5, 1, "6:55", "Sayan"),
  event("goal", 5, 1, "7:20", "Joy"),
  event("goal", 4, 1, "6:58", "Subhransu Chakraborty"),
  event("own_goal", 5, 1, "14:10", "Sayan"),
  event("penalty_miss", 4, 1, "14:40", "Dipto"),
  event("goal", 5, 2, "0:05", "Joy"),
  event("goal", 4, 2, "12:30", "Arjun"),
  event("goal", 4, 2, "13:50", "Dipto"),
  event("yellow", 4, 2, "14:20", "Rick"),
  event("goal", 5, 2, "14:25", "Mehraj"),
];

export const gambles: OpenedGamble[] = [
  { matchId: 1, teamId: 4, pick: "win", openedAt: at(14) },
  { matchId: 1, teamId: 5, pick: "win", openedAt: at(14) },
];

const row = (position: number, teamId: number, r: [number, number, number, number, number], gamblePoints: number, tieBreak: StandingRow["tieBreak"] = null): StandingRow => {
  const [won, drawn, lost, goalsFor, goalsAgainst] = r;
  return {
    position, teamId, played: won + drawn + lost, won, drawn, lost, goalsFor, goalsAgainst, goalDifference: goalsFor - goalsAgainst,
    cardPoints: 0, gamblePoints, points: won * 4 + drawn * 2 + gamblePoints, tieBreak,
  };
};

export const standings: StandingRow[] = [
  row(1, 4, [2, 1, 0, 7, 3], 1),
  row(2, 5, [2, 0, 1, 6, 4], 0, "goal_difference"),
  row(3, 2, [2, 0, 1, 5, 5], 0),
  row(4, 6, [1, 1, 1, 4, 4], -1),
  row(5, 3, [0, 2, 1, 2, 4], 0),
  row(6, 1, [0, 0, 3, 2, 6], -1),
];
