"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cx } from "./cx";

export type Tab = { id: string; label: string; content: ReactNode };

export function Tabs({ tabs, label, initial }: { tabs: Tab[]; label: string; initial?: string }) {
  const [chosen, setChosen] = useState(initial);
  const base = useId();
  const refs = useRef(new Map<string, HTMLButtonElement>());
  // Tabs can disappear on a refresh, so the choice falls back to the first one.
  const active = tabs.find((t) => t.id === chosen) ?? tabs[0];
  if (!active) return null;

  function onKeyDown(e: KeyboardEvent) {
    const i = tabs.findIndex((t) => t.id === active?.id);
    const next = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    const tab = tabs[(next + tabs.length) % tabs.length];
    if (!tab) return;
    setChosen(tab.id);
    refs.current.get(tab.id)?.focus();
  }

  return (
    <div>
      <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className="flex overflow-x-auto md:max-w-full bg-surface p-1 md:w-fit md:rounded-[0.5rem]">
        {tabs.map((t) => {
          const selected = t.id === active.id;
          return (
            <button
              key={t.id}
              ref={(el) => {
                if (el) refs.current.set(t.id, el);
                else refs.current.delete(t.id);
              }}
              type="button"
              role="tab"
              id={`${base}-${t.id}`}
              aria-selected={selected}
              aria-controls={`${base}-${t.id}-panel`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setChosen(t.id)}
              className={cx(
                "press min-h-tap shrink-0 rounded-control px-4 font-bold -outline-offset-3",
                selected ? "bg-action text-on-action outline-current" : "text-ink hover:bg-raised",
              )}
            >
              {t.label}
            </button>
          );
        })}
      </div>
      {tabs.map((t) => (
        <div
          key={t.id}
          role="tabpanel"
          id={`${base}-${t.id}-panel`}
          aria-labelledby={`${base}-${t.id}`}
          hidden={t.id !== active.id}
          tabIndex={0}
          className="pt-4"
        >
          {t.content}
        </div>
      ))}
    </div>
  );
}
