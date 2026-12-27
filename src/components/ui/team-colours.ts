import type { CSSProperties } from "react";
import type { Team } from "@/lib/types";

const NAVY = "#06163a";
const WHITE = "#ffffff";

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string): number {
  const [low = 0, high = 0] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

/** The text colour for a team's colour: navy or white, and at least 4.5:1 whatever an admin picks. */
export function inkOn(colour: string): string {
  if (contrast(colour, NAVY) >= 4.5) return NAVY;
  // A narrow band of mid tones suits neither, and black always passes there.
  return contrast(colour, WHITE) >= 4.5 ? WHITE : "#000000";
}

/** Nearly white, so it needs an edge to show on a white page. */
export const isPale = (colour: string) => contrast(colour, WHITE) < 1.25;

export interface TeamPaint {
  colour: string;
  ink: string;
  pale: boolean;
  /** For `TeamShirt ground`, when the shirt stands on the team's own colour. */
  ground: "light" | "dark";
  /** `--team` and `--team-ink`, for the `bg-team` and `text-team-ink` classes. */
  style: CSSProperties;
}

/** Everything needed to paint something in a team's colour. `fallback` is for a place not yet decided, or no colour set. */
export function teamPaint(team: Pick<Team, "colour"> | null | undefined, fallback = "#0d2659"): TeamPaint {
  const colour = team?.colour ?? fallback;
  const ink = inkOn(colour);
  return {
    colour, ink, pale: isPale(colour), ground: ink === WHITE ? "dark" : "light",
    style: { "--team": colour, "--team-ink": ink } as CSSProperties,
  };
}
