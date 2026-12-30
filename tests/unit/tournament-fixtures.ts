import type { EventType, Match, MatchEvent, Team } from "@/lib/types";

/** 1 NP Oh Yeah, 2 Khela Hobe, 3 Revengers, 4 Inter Mommy, 5 Gooners, 6 Comeback 11. */
export const teams: Team[] = [1, 2, 3, 4, 5, 6].map((id) => ({
  id, name: `Team ${id}`, shortName: `T${id}`, group: id <= 3 ? "A" : "B", captainName: "", colour: null, posterHidden: false,
}));

/** An instant on match day, in IST. */
export const at = (time: string) => new Date(`2027-01-01T${time.length === 5 ? `${time}:00` : time}+05:30`).toISOString();
export const ms = (time: string) => Date.parse(at(time));

export function makeMatch(over: Partial<Match> = {}): Match {
  return {
    id: 1, stage: "group", homeTeamId: 4, awayTeamId: 5, status: "scheduled", plannedAt: at("09:30"),
    delayMin: 0, breakBeforeMin: 0, breakLabel: null, halfLengthS: 780,
    h1StartedAt: null, h1EndedAt: null, h2StartedAt: null, h2EndedAt: null, goldenStartedAt: null, goldenEndedAt: null, finishedAt: null,
    h1StoppageS: 0, h2StoppageS: 0, walkoverWinnerId: null, version: 0, ...over,
  };
}

/** A made-up day: the order and lengths the tests were written for, not today's fixture. */
export function dayPlan(): Match[] {
  const row = (id: number, time: string, homeTeamId: number | null, awayTeamId: number | null, over: Partial<Match> = {}) =>
    makeMatch({ id, plannedAt: at(time), homeTeamId, awayTeamId, ...over });
  return [
    row(1, "09:30", 4, 5), row(2, "10:05", 2, 3), row(3, "10:40", 4, 6), row(4, "11:15", 1, 3),
    row(5, "11:50", 6, 5), row(6, "12:25", 1, 4), row(7, "13:00", 2, 5),
    row(8, "14:20", 3, 6, { breakBeforeMin: 45, breakLabel: "Lunch" }), row(9, "14:55", 1, 2),
    row(10, "15:50", null, null, { stage: "q1", halfLengthS: 1200, breakBeforeMin: 20, breakLabel: "Break" }),
    row(11, "16:39", null, null, { stage: "eliminator", halfLengthS: 1200 }),
    row(12, "17:38", null, null, { stage: "q2", halfLengthS: 1200, breakBeforeMin: 10 }),
    row(13, "18:37", null, null, { stage: "final", halfLengthS: 1200, breakBeforeMin: 10 }),
  ];
}

let nextId = 0;
export function ev(matchId: number, teamId: number, type: EventType, over: Partial<MatchEvent> = {}): MatchEvent {
  return {
    id: `e${++nextId}`, matchId, teamId, type, playerId: null, relatedPlayerId: null,
    half: 1, clockMs: 0, occurredAt: at("09:30"), voided: false, ...over,
  };
}

export const goals = (matchId: number, teamId: number, count: number) =>
  Array.from({ length: count }, () => ev(matchId, teamId, "goal"));

/** Finishes matches with the given home-away scores, e.g. `{ 1: [2, 1] }`. */
export function play(results: Record<number, [number, number]>, matches = dayPlan()) {
  const events: MatchEvent[] = [];
  const played = matches.map((m): Match => {
    const result = results[m.id];
    if (!result) return m;
    events.push(...goals(m.id, m.homeTeamId!, result[0]), ...goals(m.id, m.awayTeamId!, result[1]));
    return { ...m, status: "finished" };
  });
  return { matches: played, events };
}
