import type { LineupEntry, Player } from "@/lib/types";

export type Place = "keeper" | "starts" | "bench" | "absent";
export type Places = Record<string, Place>;
export const STARTERS = 6;

/** The saved line-up. Whoever it leaves out is absent; with no line-up yet, everyone is on the bench. */
export function placesFrom(squad: Player[], entries: LineupEntry[]): Places {
  return Object.fromEntries(squad.map((p) => {
    const entry = entries.find((l) => l.playerId === p.id);
    const place: Place = !entry ? (entries.length > 0 ? "absent" : "bench") : entry.isKeeper ? "keeper" : entry.isStarter ? "starts" : "bench";
    return [p.id, place];
  }));
}

export const starterCount = (places: Places) => Object.values(places).filter((p) => p === "keeper" || p === "starts").length;

/** Null when there is no room for a seventh starter. A new keeper sends the old one outfield. */
export function movePlayer(places: Places, playerId: string, to: Place): Places | null {
  const next: Places = { ...places };
  if (to === "keeper") {
    for (const [id, place] of Object.entries(next)) if (place === "keeper") next[id] = "starts";
  }
  next[playerId] = to;
  return starterCount(next) > STARTERS ? null : next;
}

/** What still stops this team from starting, in plain words. Empty when ready. */
export function missingFrom(squad: Player[], places: Places): string[] {
  if (squad.length < STARTERS) {
    const n = STARTERS - squad.length;
    return [`Add ${n} more ${n === 1 ? "player" : "players"} to the squad.`];
  }
  const missing: string[] = [];
  const short = STARTERS - starterCount(places);
  if (short > 0) missing.push(`Choose ${short} more ${short === 1 ? "starter" : "starters"}.`);
  if (!Object.values(places).includes("keeper")) missing.push("Choose the goalkeeper.");
  return missing;
}

export function lineupInput(places: Places) {
  const ids = (...wanted: Place[]) => Object.keys(places).filter((id) => wanted.includes(places[id]!));
  return { starters: ids("keeper", "starts"), keeperId: ids("keeper")[0] ?? null, bench: ids("bench") };
}
