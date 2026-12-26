import { cx } from "./cx";

/** Holds the space of something still loading. Size it with classes; wrap a group in SkeletonGroup. */
export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden className={cx("block animate-pulse rounded-control bg-cloth-raised", className)} />;
}

export function SkeletonGroup({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div role="status" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}
