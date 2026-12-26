import { cx } from "./cx";

/** The word "Live", with the phase if known: "Live, second half". */
export function LiveBadge({ phase, className }: { phase?: string; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-2 font-semibold text-live", className)}>
      <span aria-hidden className="size-2 shrink-0 animate-pulse rounded-full bg-live" />
      <span>
        Live
        {phase && <span className="text-ivory">, {phase}</span>}
      </span>
    </span>
  );
}
