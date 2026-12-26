import { cx } from "./cx";

/** One line of a match comparison. Each side's bar grows outwards from the middle; the larger one is brighter. */
export function StatBar({ label, home, away, unit = "" }: { label: string; home: number; away: number; unit?: string }) {
  const total = home + away;
  const share = (n: number) => (total > 0 ? n / total : 0);
  const side = (n: number, other: number, origin: "origin-left" | "origin-right") => (
    <span className="block h-1.5 flex-1 bg-cloth-raised">
      <span
        className={cx("block h-full", origin, n >= other ? "bg-ivory" : "bg-dust/60")}
        style={{ transform: `scaleX(${share(n)})` }}
      />
    </span>
  );
  return (
    <div>
      <dl className="flex items-baseline justify-between gap-3">
        <dd className={cx("figures w-14 text-lg", home < away && "text-dust")}>
          <span className="sr-only">Home </span>
          {home}
          {unit}
        </dd>
        <dt className="text-center text-dust">{label}</dt>
        <dd className={cx("figures w-14 text-right text-lg", away < home && "text-dust")}>
          <span className="sr-only">Away </span>
          {away}
          {unit}
        </dd>
      </dl>
      <div aria-hidden className="mt-1 flex gap-1">
        {side(home, away, "origin-right")}
        {side(away, home, "origin-left")}
      </div>
    </div>
  );
}
