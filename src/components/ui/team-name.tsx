import type { Team } from "@/lib/types";
import { cx } from "./cx";
import { teamInitials } from "./labels";

const SHIRT = "M10.5 3 1.5 7.6l2.7 7.2 3.3-1.2V29h17V13.6l3.3 1.2 2.7-7.2-9-4.6a5.7 5.7 0 0 1-11 0z";

/** The team's shirt in its own colour, or a neutral shirt with initials until the colour is known. */
export function TeamShirt({ team, size = 24, className }: { team: Team | null; size?: number; className?: string }) {
  const colour = team?.colour ?? null;
  const initials = team ? teamInitials(team) : "";
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className={cx("shrink-0", className)}>
      <path
        d={SHIRT}
        fill={colour ?? (team ? "var(--color-dust)" : "none")}
        stroke={colour ? "var(--color-ivory)" : "var(--color-dust)"}
        strokeWidth="1.5"
        strokeLinejoin="round"
        strokeDasharray={team ? undefined : "3 2.5"}
      />
      {team && !colour && (
        <text x="16" y="23" textAnchor="middle" fill="var(--color-ground)" className="figures" fontSize={initials.length > 2 ? 10 : 12}>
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
  className,
}: {
  team: Team | null;
  placeholder?: string;
  /** Use the short name. The full name is still read out. */
  short?: boolean;
  /** Puts the shirt after the name, for an away side aligned right. */
  reverse?: boolean;
  shirtSize?: number;
  className?: string;
}) {
  return (
    <span className={cx("inline-flex min-w-0 items-center gap-2", reverse && "flex-row-reverse text-right", className)}>
      <TeamShirt team={team} size={shirtSize} />
      <span className={cx("min-w-0 break-words", !team && "text-dust")}>
        {!team ? placeholder : short && team.shortName !== team.name ? <abbr title={team.name} className="no-underline">{team.shortName}</abbr> : team.name}
      </span>
    </span>
  );
}
