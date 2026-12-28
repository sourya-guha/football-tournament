"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { CREDIT } from "@/components/shell/credit";

/** Runs `work` once the page has loaded and the browser has nothing better to do. Returns a way to call it off. */
function whenIdle(work: () => void): () => void {
  let cancel = () => {};
  const wait = () => {
    // Safari has no requestIdleCallback.
    if (typeof requestIdleCallback === "undefined") {
      const timer = setTimeout(work, 300);
      cancel = () => clearTimeout(timer);
    } else {
      const id = requestIdleCallback(work, { timeout: 2000 });
      cancel = () => cancelIdleCallback(id);
    }
  };
  if (document.readyState === "complete") wait();
  else window.addEventListener("load", wait, { once: true });
  return () => {
    window.removeEventListener("load", wait);
    cancel();
  };
}

/** The navy box in the middle of the light, for logging in and choosing a password. Goes in a PageShell with DOOR_PAGE. */
export function LoginDoor({ title, children }: { title: string; children: ReactNode }) {
  const light = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);

  // The form already works when this runs, so the rings can be late or missing without anyone waiting for them.
  useEffect(() => {
    let gone = false;
    let stop: (() => void) | undefined;
    const cancel = whenIdle(() => {
      import("./rings").then(({ startRings }) => {
        if (!gone && light.current && box.current) stop = startRings(light.current, box.current);
      }).catch(() => {}); // only decoration: the glow stays
    });
    return () => {
      gone = true;
      cancel();
      stop?.();
    };
  }, []);

  return (
    <div className="night relative isolate grid min-h-[calc(100svh-var(--spacing-header)-var(--spacing-bottom-nav))] place-items-center overflow-clip px-4 py-24 lg:min-h-[calc(100svh-var(--spacing-header-wide))] lg:py-10">
      <div aria-hidden className="absolute inset-0 -z-1 bg-[radial-gradient(ellipse_62%_46%_at_50%_50%,#1657e059,transparent)]" />
      <div ref={light} aria-hidden data-testid="rings" className="pointer-events-none absolute inset-0 -z-1" />
      <div ref={box} className="night w-full max-w-[430px] scheme-dark rounded-card px-6 pt-7 pb-4 shadow-[0_0_0_2px_var(--color-royal),0_0_60px_#1657e066] md:px-10 md:pt-8">
        <h1 className="headline text-center text-[2.875rem]">{title}</h1>
        <p className="mt-1 mb-5 text-center font-semibold text-muted">{CREDIT}</p>
        {children}
      </div>
    </div>
  );
}
