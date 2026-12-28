import type { ReactNode } from "react";
import { cx } from "./cx";

/** Says what is missing and what to do about it. */
export function EmptyState({ title, children, action, className }: { title: string; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx("flex flex-col items-start gap-3 rounded-card bg-surface px-4 py-6 md:px-6", className)}>
      <p className="font-headline text-xl font-extrabold">{title}</p>
      {children && <div className="max-w-prose text-muted">{children}</div>}
      {action}
    </div>
  );
}
