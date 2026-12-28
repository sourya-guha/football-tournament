"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Icon } from "./icons";
import { StatusMessage, type Tone } from "./status-message";

type Toast = { id: number; tone: Tone; text: string };
type ShowToast = (text: string, tone?: Tone) => void;

const ToastContext = createContext<ShowToast | null>(null);
const VISIBLE_MS = 6000;

/** `const toast = useToast(); toast("Player added", "success")`. Errors stay until dismissed. */
export function useToast(): ShowToast {
  const show = useContext(ToastContext);
  if (!show) throw new Error("useToast needs ToastProvider, which the root layout adds");
  return show;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(0);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: number) => setToasts((all) => all.filter((t) => t.id !== id)), []);
  const show = useCallback<ShowToast>(
    (text, tone = "info") => {
      const id = nextId.current++;
      // The same message twice in a row replaces itself instead of piling up.
      setToasts((all) => [...all.filter((t) => t.text !== text).slice(-2), { id, tone, text }]);
      if (tone === "error") return;
      const timer = setTimeout(() => {
        timers.current.delete(timer);
        dismiss(id);
      }, VISIBLE_MS);
      timers.current.add(timer);
    },
    [dismiss],
  );
  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  const list = useMemo(
    () =>
      toasts.map((t) => (
        <StatusMessage
          key={t.id}
          tone={t.tone}
          className="pointer-events-auto day w-full rounded-r-control shadow-card outline outline-line md:max-w-sm"
          action={
            <button type="button" onClick={() => dismiss(t.id)} className="press -my-2 -mr-1 grid size-11 shrink-0 place-items-center text-muted hover:text-ink">
              <Icon name="close" title="Dismiss" />
            </button>
          }
        >
          {t.text}
        </StatusMessage>
      )),
    [toasts, dismiss],
  );

  return (
    <ToastContext value={show}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--spacing-bottom-nav)+env(safe-area-inset-bottom)+0.75rem)] z-50 flex flex-col items-end gap-2 px-4 md:px-6 lg:bottom-6">
        {list}
      </div>
    </ToastContext>
  );
}
