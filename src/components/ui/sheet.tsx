"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { cx } from "./cx";
import { Icon } from "./icons";

/** Slides up from the bottom on phones and opens as a centred dialog on laptops. The browser traps focus. */
export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        // A file picker inside the sheet also fires "cancel"; only the dialog's own one closes it.
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        onClose();
      }}
      // The browser can close it without asking, for example on a second press of Escape.
      onClose={(e) => {
        if (e.target === e.currentTarget && open) onClose();
      }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className={cx(
        "mx-auto mt-auto mb-0 max-h-[88dvh] w-full max-w-full flex-col rounded-t-sheet bg-cloth-raised text-ivory open:flex",
        "backdrop:bg-ground/80 md:my-auto md:max-w-lg md:rounded-control",
        "transition-transform duration-200 ease-out starting:open:translate-y-10",
      )}
    >
      <div className="flex min-h-0 flex-col">
        <div className="flex items-center justify-between gap-4 py-2 pr-2 pl-4 md:pl-6">
          <h2 id={titleId} className="font-display text-xl font-semibold">
            {title}
          </h2>
          <button type="button" onClick={onClose} className="press grid size-11 shrink-0 place-items-center rounded-control text-dust hover:text-ivory">
            <Icon name="close" title="Close" size={24} />
          </button>
        </div>
        <div className="min-h-0 overflow-y-auto overscroll-contain px-4 pb-6 md:px-6">{children}</div>
        {footer && (
          <div className="flex flex-wrap gap-3 bg-cloth px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:px-6">{footer}</div>
        )}
      </div>
    </dialog>
  );
}
