import type { ReactNode } from "react";
import { cx } from "./cx";
import { Icon, type IconName } from "./icons";

export type Tone = "info" | "success" | "error";

const TONES: Record<Tone, { icon: IconName | null; className: string }> = {
  info: { icon: null, className: "border-dust" },
  success: { icon: "check", className: "border-win" },
  error: { icon: "alert", className: "border-loss" },
};

/** A message in the page. Errors are read out at once; the rest wait their turn. */
export function StatusMessage({ tone = "info", children, action, className }: { tone?: Tone; children: ReactNode; action?: ReactNode; className?: string }) {
  const { icon, className: toneClass } = TONES[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cx("flex items-center gap-3 border-l-4 bg-cloth-raised px-3 py-3", toneClass, className)}
    >
      {icon && <Icon name={icon} className={tone === "error" ? "text-loss" : "text-win"} />}
      <div className="min-w-0 flex-1">{children}</div>
      {action}
    </div>
  );
}
