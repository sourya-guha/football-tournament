import type { ComponentProps } from "react";
import { cx } from "./cx";

export type ButtonVariant = "primary" | "quiet" | "danger";
export type ButtonSize = "md" | "console";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-action text-on-action hover:bg-action-strong",
  quiet: "border-2 border-current text-ink hover:bg-raised",
  danger: "bg-loss-deep text-white hover:bg-[#a3161f]",
};
const SIZES: Record<ButtonSize, string> = {
  md: "min-h-tap px-5 py-2",
  console: "min-h-tap-console px-4 py-2",
};

/** For links that should look like buttons: `<Link className={buttonClass("primary")}>`. */
export function buttonClass(variant: ButtonVariant = "primary", size: ButtonSize = "md", className?: string): string {
  return cx(
    "press relative inline-flex items-center justify-center gap-2 rounded-control text-center font-bold select-none",
    "disabled:cursor-not-allowed disabled:opacity-50 aria-busy:cursor-progress",
    VARIANTS[variant],
    SIZES[size],
    className,
  );
}

export function Spinner() {
  return (
    <span
      aria-hidden
      data-motion="essential"
      className="size-4 shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent"
    />
  );
}

type ButtonProps = ComponentProps<"button"> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Shows a spinner and ignores presses. Change the label too, for example "Saving". */
  loading?: boolean;
};

export function Button({ variant, size, loading = false, className, children, type = "button", onClick, ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClass(variant, size, className)}
      aria-busy={loading || undefined}
      // aria-disabled rather than disabled: the button keeps focus while it works.
      aria-disabled={loading || undefined}
      onClick={loading ? (e) => e.preventDefault() : onClick}
      {...rest}
    >
      {loading && <Spinner />}
      {children}
    </button>
  );
}
