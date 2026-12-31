import { goldenFromMs } from "@/lib/tournament/clock";
import type { EventType, Match, MatchEvent, Stage, Team } from "@/lib/types";

export const EVENT_LABELS: Record<EventType, string> = {
  goal: "Goal",
  penalty_goal: "Penalty scored",
  penalty_miss: "Penalty missed",
  own_goal: "Own goal",
  shot: "Shot off target",
  shot_on_target: "Shot on target",
  save: "Save",
  foul: "Foul",
  yellow: "Yellow card",
  red: "Red card",
  corner: "Corner",
  offside: "Offside",
  sub: "Substitution",
  keeper: "New goalkeeper",
  possession: "Possession",
  shootout_scored: "Shootout penalty scored",
  shootout_missed: "Shootout penalty missed",
};

const STAGE_LABELS: Record<Exclude<Stage, "group">, string> = {
  q1: "Qualifier 1",
  eliminator: "Eliminator",
  q2: "Qualifier 2",
  final: "Final",
};

export function matchLabel(match: Pick<Match, "id" | "stage">): string {
  return match.stage === "group" ? `Match ${match.id}` : STAGE_LABELS[match.stage];
}

/** Minute as football counts it: the first minute is 1', stoppage reads 13+2', and the Golden Period GP 1'. */
export function eventMinute(event: Pick<MatchEvent, "half" | "clockMs">, match: Pick<Match, "halfLengthS" | "h2StartedAt" | "goldenStartedAt">): string {
  const golden = event.half === 2 ? event.clockMs - goldenFromMs(match) : -1;
  if (golden >= 0) return `GP ${Math.floor(golden / 60_000) + 1}'`;
  const perHalf = Math.round(match.halfLengthS / 60);
  const minute = Math.floor(event.clockMs / 60_000) + 1;
  const end = perHalf * event.half;
  return minute > perHalf ? `${end}+${minute - perHalf}'` : `${end - perHalf + minute}'`;
}

const kickoff = new Intl.DateTimeFormat("en-GB", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" });

/** "9:30". Always Indian time; the whole cup is played in one day, so am and pm are left out. */
export function formatKickoff(iso: string): string {
  return kickoff
    .formatToParts(new Date(iso))
    .filter((p) => p.type === "hour" || p.type === "minute" || (p.type === "literal" && p.value === ":"))
    .map((p) => p.value)
    .join("");
}

/** Two or three characters for a neutral shirt: "Inter Mommy" is IM, "Comeback 11" is C11. */
export function teamInitials(team: Pick<Team, "name">): string {
  const words = team.name.split(/\s+/).filter((w) => w && w.toUpperCase() !== "FC");
  const [first = "", second] = words;
  if (first.length <= 3 && first === first.toUpperCase()) return first;
  if (!second) return first.slice(0, 2);
  return (first.charAt(0) + (/^\d+$/.test(second) ? second : second.charAt(0))).toUpperCase().slice(0, 3);
}
