import { cx } from "./cx";

export type ScoreSize = "hero" | "md" | "sm";

const SIZES: Record<ScoreSize, { text: string; gap: string }> = {
  hero: { text: "text-score", gap: "gap-[0.18em]" },
  md: { text: "text-3xl", gap: "gap-3" },
  sm: { text: "text-lg", gap: "gap-2" },
};

/** The score in struck gold. Each side carries data-side so the goal animation can find it. */
export function ScoreDigits({
  home,
  away,
  homeName,
  awayName,
  shootout,
  size = "md",
  className,
}: {
  home: number;
  away: number;
  homeName: string;
  awayName: string;
  /** Pass only when the match went to penalties. */
  shootout?: { home: number; away: number } | null;
  size?: ScoreSize;
  className?: string;
}) {
  const s = SIZES[size];
  return (
    <span className={cx("inline-flex flex-col items-center", className)}>
      <span className="sr-only">
        {homeName} {home}, {awayName} {away}
        {shootout && `. Penalties: ${shootout.home} to ${shootout.away}`}
      </span>
      <span aria-hidden className={cx("figures inline-flex items-center text-gold-light", s.text, s.gap)}>
        <span data-side="home">{home}</span>
        <span className="h-[0.06em] min-h-0.5 w-[0.28em] bg-dust" />
        <span data-side="away">{away}</span>
      </span>
      {shootout && (
        <span aria-hidden className={cx("text-dust", size === "sm" ? "text-sm" : "text-base")}>
          {shootout.home}-{shootout.away} on penalties
        </span>
      )}
    </span>
  );
}
