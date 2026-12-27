import type { Team } from "@/lib/types";
import { cx } from "./cx";
import { teamInitials } from "./labels";

export const SHIRT_PATH = "M10.5 3 1.5 7.6l2.7 7.2 3.3-1.2V29h17V13.6l3.3 1.2 2.7-7.2-9-4.6a5.7 5.7 0 0 1-11 0z";

const OUTLINES = { light: "var(--color-navy)", dark: "var(--color-white)" };

/**
 * The team's shirt in its own colour, or a neutral shirt with initials until the colour is known. The outline is navy
 * on white and white on navy, so white shows on white and black shows on navy. It follows `night` and `day` by itself.
 */
export function TeamShirt({ team, size = 24, ground, className }: {
  team: Team | null;
  size?: number;
  /** What is behind the shirt, only when that is neither the page nor a `night` section: a team's colour, say. See `teamPaint`. */
  ground?: "light" | "dark";
  className?: string;
}) {
  const colour = team?.colour ?? null;
  const initials = team ? teamInitials(team) : "";
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className={cx("shrink-0", className)}>
      <path
        d={SHIRT_PATH}
        fill={colour ?? (team ? "var(--color-surface)" : "none")}
        stroke={ground ? OUTLINES[ground] : team ? "var(--color-shirt-line)" : "var(--color-muted)"}
        strokeWidth="1.6"
        strokeLinejoin="round"
        strokeDasharray={team ? undefined : "3 2.5"}
      />
      {team && !colour && (
        <text x="16" y="23" textAnchor="middle" fill="var(--color-ink)" className="figures" fontSize={initials.length > 2 ? 10 : 12}>
          {initials}
        </text>
      )}
    </svg>
  );
}

/** Shirt and name. Without a team it shows the placeholder, such as "1st place" in the bracket. */
export function TeamName({
  team,
  placeholder = "To be decided",
  short = false,
  reverse = false,
  shirtSize = 24,
  ground,
  className,
}: {
  team: Team | null;
  placeholder?: string;
  /** Use the short name. The full name is still read out. */
  short?: boolean;
  /** Puts the shirt after the name, for an away side aligned right. */
  reverse?: boolean;
  shirtSize?: number;
  /** As in TeamShirt. */
  ground?: "light" | "dark";
  className?: string;
}) {
  return (
    <span className={cx("inline-flex min-w-0 items-center gap-2", reverse && "flex-row-reverse text-right", className)}>
      <TeamShirt team={team} size={shirtSize} ground={ground} />
      <span className={cx("min-w-0 break-words", !team && "text-muted")}>
        {!team ? placeholder : short && team.shortName !== team.name ? <abbr title={team.name} className="no-underline">{team.shortName}</abbr> : team.name}
      </span>
    </span>
  );
}
