import { cx } from "./cx";

/** The word "Live" on lime, with the phase beside it if known: "Live, second half". */
export function LiveBadge({ phase, className }: { phase?: string; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-2 font-semibold whitespace-nowrap", className)}>
      <span className="inline-flex items-center gap-2 rounded-[4px] bg-lime px-2 py-0.5 leading-5 font-bold text-navy">
        <span aria-hidden className="size-2 shrink-0 animate-pulse rounded-full bg-navy" />
        Live
      </span>
      {phase && <span><span className="sr-only">, </span>{phase}</span>}
    </span>
  );
}
