import type { Player, Position } from "@/lib/types";

const LINES: Position[] = ["DEF", "MID", "FWD"];
/** More than this side by side is unreadable at 360px. */
const MAX_IN_LINE = 4;

/** Starters from the goal outwards: keeper first, then defence, midfield and attack. Empty lines are left out. */
export function pitchLines(starters: { player: Player; isKeeper: boolean }[]): Player[][] {
  const byNumber = [...starters].sort((a, b) => a.player.jerseyNo - b.player.jerseyNo);
  const keeper = byNumber.find((s) => s.isKeeper) ?? byNumber.find((s) => s.player.position === "GK");
  const outfield = byNumber.filter((s) => s !== keeper).map((s) => s.player);
  const lines = LINES.flatMap((position) => {
    // A goalkeeper picked to play outfield stands with the defence.
    const line = outfield.filter((p) => p.position === position || (position === "DEF" && p.position === "GK"));
    return line.length > MAX_IN_LINE ? [line.slice(0, 2), line.slice(2)] : [line];
  });
  return [keeper ? [keeper.player] : [], ...lines].filter((l) => l.length > 0);
}
