"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Crest } from "../shell/crest";
import { Button } from "../ui/button";
import styles from "./cover.module.css";
import { COVER_SCRIPT, decideIntro, introSeen, markIntroSeen, type IntroMode } from "./intro-gate";
import { prefersReducedMotion } from "./reduced-motion";
import { useHydrated } from "./use-hydrated";
import { useLatest } from "./use-latest";

const STALL_MS = 4000;
const STILL_MS = 5000;
/** The film's last frames are black; leave before them. */
const FILM_END_S = 26.3;
const HANDOVER_S = 1.2;

function currentMode(): IntroMode {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return decideIntro({
    seen: introSeen(),
    reducedMotion: prefersReducedMotion(),
    saveData: connection?.saveData ?? false,
    effectiveType: connection?.effectiveType,
  });
}

/** Very old browsers know the tag but not its methods; there it is a plain overlay. */
const closeDialog = (box: HTMLDialogElement) => (typeof box.close === "function" ? box.close() : box.removeAttribute("open"));

/**
 * The film, once per device, over a page that is already live underneath. Put `<Intro />` anywhere in the home page.
 * It then hands the crest over to the header. `onDone` is called as soon as the page is clear, film or no film.
 */
export function Intro({ force, onDone }: { /** Show it whatever the gate says, for previews. */ force?: "still" | "video"; onDone?: () => void }) {
  const hydrated = useHydrated();
  if (hydrated) return <Gate force={force} onDone={onDone} />;
  // On a first visit this hides the page until the film is ready, so the score doesn't flash first. It lifts by itself.
  return (
    <>
      <div aria-hidden hidden suppressHydrationWarning className={`fixed inset-0 z-50 bg-ground ${styles.cover}`} />
      <script dangerouslySetInnerHTML={{ __html: COVER_SCRIPT }} />
    </>
  );
}

function Gate({ force, onDone }: { force?: "still" | "video"; onDone?: () => void }) {
  // Decided once: marking it as seen must not remove it half way through.
  const [mode, setMode] = useState<IntroMode>(() => force ?? currentMode());
  const done = useLatest(onDone);
  useEffect(() => {
    if (mode === "none") done.current?.();
  }, [mode, done]);
  return mode === "none" ? null : <IntroOverlay mode={mode} onDone={() => setMode("none")} />;
}

function IntroOverlay({ mode, onDone }: { mode: "still" | "video"; onDone: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const ground = useRef<HTMLDivElement>(null);
  const film = useRef<HTMLDivElement>(null);
  const crest = useRef<HTMLDivElement>(null);
  const skip = useRef<HTMLButtonElement>(null);
  const leaving = useRef(false);
  const cleanup = useRef<(() => void) | null>(null);
  const stall = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [filming, setFilming] = useState(mode === "video");
  const [muted, setMuted] = useState(true);
  const done = useLatest(onDone);

  const leave = useCallback(async () => {
    if (leaving.current) return;
    leaving.current = true;
    clearTimeout(stall.current);
    markIntroSeen();
    video.current?.pause();

    // From here the page underneath is usable: the overlay stops being modal and lets every tap through.
    const box = dialog.current;
    if (box?.open) {
      closeDialog(box);
      box.inert = true;
      box.setAttribute("open", "");
    }
    const target = document.querySelector<HTMLElement>('header a[href="/"] img');
    let cancelled = false;
    cleanup.current = () => {
      cancelled = true;
      target?.style.removeProperty("opacity");
    };
    const end = () => {
      if (cancelled) return;
      cleanup.current?.();
      done.current();
    };

    let gsap: typeof import("gsap").gsap;
    try {
      ({ gsap } = await import("gsap"));
    } catch {
      return end();
    }
    if (cancelled) return;
    if (prefersReducedMotion() || !crest.current) {
      const fade = gsap.to(box, { opacity: 0, duration: 0.25, ease: "none", onComplete: end });
      const undo = cleanup.current;
      cleanup.current = () => {
        fade.kill();
        undo?.();
      };
      return;
    }

    const from = crest.current.getBoundingClientRect();
    const to = target?.getBoundingClientRect();
    const landed = to && to.width > 0 && to.bottom > 0;
    const timeline = gsap.timeline({ onComplete: end });
    timeline
      .to(film.current, { opacity: 0, duration: 0.3, ease: "power1.in" }, 0)
      .fromTo(crest.current, { opacity: 0, scale: 0.86 }, { opacity: 1, scale: 1, duration: 0.35, ease: "power2.out" }, 0.05)
      .to(ground.current, { opacity: 0, duration: 0.55, ease: "power1.inOut" }, 0.5);
    if (landed && target) {
      target.style.opacity = "0";
      timeline
        .to(crest.current, { x: to.left + to.width / 2 - (from.left + from.width / 2), duration: HANDOVER_S - 0.5, ease: "power3.inOut" }, 0.5)
        .to(crest.current, { y: to.top + to.height / 2 - (from.top + from.height / 2), duration: HANDOVER_S - 0.5, ease: "power2.inOut" }, 0.5)
        .to(crest.current, { scale: to.width / from.width, duration: HANDOVER_S - 0.5, ease: "power2.inOut" }, 0.5);
    } else timeline.to(crest.current, { opacity: 0, duration: 0.4 }, HANDOVER_S - 0.4);
    const undo = cleanup.current;
    cleanup.current = () => {
      timeline.kill();
      undo?.();
    };
  }, [done]);

  // Before the browser paints, so nothing shows between the cover and the film.
  useLayoutEffect(() => {
    const box = dialog.current;
    if (!box) return;
    if (!box.open) {
      if (typeof box.showModal === "function") box.showModal();
      else box.setAttribute("open", "");
      // The dialog would pick the first button.
      skip.current?.focus({ preventScroll: true });
    }
    return () => {
      cleanup.current?.();
      cleanup.current = null;
      leaving.current = false;
      if (box.open) closeDialog(box);
    };
  }, []);

  /** Gives up unless something plays within four seconds. */
  const watch = useCallback(() => {
    clearTimeout(stall.current);
    stall.current = setTimeout(() => void leave(), STALL_MS);
  }, [leave]);

  useEffect(() => {
    if (!filming) {
      const timer = setTimeout(() => void leave(), STILL_MS);
      return () => clearTimeout(timer);
    }
    const film = video.current;
    if (!film) return;
    // React does not write the attribute, and browsers only allow autoplay when it is there.
    film.muted = true;
    watch();
    film.play()?.catch((error: unknown) => {
      // An abort is our own pause; anything else means the browser will not play it.
      if (!(error instanceof DOMException && error.name === "AbortError")) void leave();
    });
    return () => clearTimeout(stall.current);
  }, [filming, watch, leave]);

  const keepPlaying = () => clearTimeout(stall.current);

  return (
    <dialog
      ref={dialog}
      aria-label="Intro film"
      onCancel={(e) => {
        e.preventDefault();
        void leave();
      }}
      // A second press of Escape closes it without asking.
      onClose={(e) => {
        if (!e.currentTarget.open) void leave();
      }}
      className="pointer-events-auto fixed inset-0 z-50 m-0 size-full max-h-none max-w-none overflow-hidden bg-transparent text-ivory backdrop:bg-transparent inert:pointer-events-none"
    >
      <div ref={ground} className="absolute inset-0 bg-ground" />
      <div ref={film} className="relative flex h-full flex-col items-center justify-center gap-4 py-4">
        {/* Its natural shape at any window size: faces are never cropped or stretched. */}
        <div className="relative aspect-[772/576] w-[min(100vw,772px,calc((100dvh-7rem)*772/576))]">
          {filming ? (
            <video
              ref={video}
              src="/media/intro.mp4"
              poster="/media/intro-poster.jpg"
              muted
              playsInline
              preload="auto"
              width={772}
              height={576}
              aria-label="Old school photos, then the words Boots and Brotherhood Cup, 1 January 2027"
              className="size-full object-contain"
              onPlaying={keepPlaying}
              onTimeUpdate={(e) => {
                keepPlaying();
                if (e.currentTarget.currentTime >= FILM_END_S) void leave();
              }}
              onWaiting={watch}
              onStalled={(e) => {
                if (e.currentTarget.readyState < 3) watch();
              }}
              onEnded={() => void leave()}
              onError={() => void leave()}
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element -- already the right size, and it must not wait for the optimiser
            <img src="/media/intro-poster.jpg" width={772} height={576} alt="The old school team resting on the pitch" className="size-full object-contain" />
          )}
        </div>
        <div className="flex w-[min(100vw,772px)] justify-between gap-3 px-4">
          {filming ? (
            <Button
              variant="quiet"
              onClick={() => {
                const next = !muted;
                if (video.current) video.current.muted = next;
                setMuted(next);
              }}
            >
              {muted ? "Sound on" : "Sound off"}
            </Button>
          ) : (
            <Button variant="quiet" onClick={() => setFilming(true)}>
              Play the film
            </Button>
          )}
          <Button ref={skip} onClick={() => void leave()}>
            Skip
          </Button>
        </div>
      </div>
      <div className="pointer-events-none absolute inset-0 grid place-items-center">
        <div ref={crest} className="opacity-0">
          <Crest size={260} />
        </div>
      </div>
    </dialog>
  );
}
