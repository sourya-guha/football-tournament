"use client";

import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { Button, buttonClass, type ButtonSize, type ButtonVariant } from "./button";
import { cx } from "./cx";

type Props = {
  children: ReactNode;
  onConfirm: () => void;
  /** Asked when the button is pressed by keyboard or screen reader, for example "Start the match?" */
  confirmText: string;
  /** The confirming button's label. Defaults to the button's own label. */
  confirmLabel?: ReactNode;
  holdMs?: number;
  variant?: ButtonVariant;
  size?: ButtonSize;
  disabled?: boolean;
  loading?: boolean;
  className?: string;
};

/**
 * For actions that are awkward to take back. Mouse and touch hold it down for a second;
 * keyboard and screen reader users, who cannot hold, get a confirm step instead.
 */
export function HoldButton({
  children,
  onConfirm,
  confirmText,
  confirmLabel,
  holdMs = 1000,
  variant = "primary",
  size = "console",
  disabled = false,
  loading = false,
  className,
}: Props) {
  const [mode, setMode] = useState<"idle" | "holding" | "hint" | "confirm">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** When the press began, on the browser's own event clock. Null once it is confirmed or let go. */
  const pressedAt = useRef<number | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const confirmButton = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  const blocked = disabled || loading;

  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (mode === "confirm") confirmButton.current?.focus();
    else if (returnFocus.current) {
      returnFocus.current = false;
      button.current?.focus();
    }
  }, [mode]);

  // Something else (another laptop, say) can block the button mid-hold.
  useEffect(() => {
    if (!blocked) return;
    clearTimeout(timer.current);
    pressedAt.current = null;
  }, [blocked]);

  function start(e: PointerEvent) {
    if (blocked || e.button !== 0 || !e.isPrimary) return;
    clearTimeout(timer.current);
    pressedAt.current = e.timeStamp;
    setMode("holding");
    timer.current = setTimeout(finish, holdMs);
  }
  function finish() {
    clearTimeout(timer.current);
    pressedAt.current = null;
    setMode("idle");
    onConfirm();
  }
  function release(e: PointerEvent) {
    if (pressedAt.current === null) return;
    // On a busy laptop the timer can run late, so a press that really lasted long enough still counts.
    if (e.type === "pointerup" && e.timeStamp - pressedAt.current >= holdMs) return finish();
    clearTimeout(timer.current);
    pressedAt.current = null;
    setMode("hint");
  }
  function closeConfirm() {
    returnFocus.current = true;
    setMode("idle");
  }

  if (mode === "confirm" && !blocked) {
    return (
      <div
        role="group"
        aria-label={confirmText}
        className={cx("flex flex-wrap items-center gap-2", className)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            closeConfirm();
          }
        }}
      >
        <p className="basis-full">{confirmText}</p>
        <Button
          ref={confirmButton}
          variant={variant}
          size={size}
          onClick={() => {
            closeConfirm();
            onConfirm();
          }}
        >
          {confirmLabel ?? children}
        </Button>
        <Button variant="quiet" size={size} onClick={closeConfirm}>
          Cancel
        </Button>
      </div>
    );
  }

  const holding = mode === "holding" && !blocked;
  return (
    <span className={cx("inline-flex flex-col gap-1", className)}>
      <button
        ref={button}
        type="button"
        disabled={disabled}
        aria-busy={loading || undefined}
        aria-disabled={loading || undefined}
        className={cx(buttonClass(variant, size), "touch-manipulation overflow-hidden [-webkit-touch-callout:none]")}
        onPointerDown={start}
        onPointerUp={release}
        onPointerLeave={release}
        onPointerCancel={release}
        onContextMenu={(e) => e.preventDefault()}
        // detail is 0 only when the click came from a keyboard or assistive technology.
        onClick={(e) => {
          if (e.detail === 0 && !blocked) setMode("confirm");
        }}
      >
        <span
          aria-hidden
          data-motion="essential"
          data-testid="hold-progress"
          className={cx("absolute inset-0 origin-left", variant === "primary" ? "bg-hold" : variant === "danger" ? "bg-navy/60" : "bg-accent/25")}
          style={{
            transform: `scaleX(${holding ? 1 : 0})`,
            transition: `transform ${holding ? holdMs : 150}ms linear`,
          }}
        />
        <span className="relative">{children}</span>
      </button>
      <span aria-live="polite" className="min-h-5 text-sm text-muted">
        {mode === "hint" && !blocked ? "Keep holding until the bar fills" : ""}
      </span>
    </span>
  );
}
