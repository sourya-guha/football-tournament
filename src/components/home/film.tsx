"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "../motion/reduced-motion";
import { useHydrated } from "../motion/use-hydrated";
import { Button } from "../ui/button";
import { filmWaitsForTap } from "./film-rules";

const SIZE = { width: 772, height: 576 };
const STILL = "/media/intro-poster.jpg";

/** The last frames are black, so it starts again before them. */
const END_S = 26.3;

/**
 * Loads when nearly in view, plays silently while in view, and pauses out of view. A tap turns the sound on.
 * On slow or data-saving connections and with reduced motion it is a still picture until someone presses Play.
 */
export function Film() {
  const hydrated = useHydrated();
  const reduced = usePrefersReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [near, setNear] = useState(false);
  const [inView, setInView] = useState(false);
  /** What the visitor last asked for. Null until then. */
  const [wanted, setWanted] = useState<"play" | "pause" | null>(null);
  const [refused, setRefused] = useState(false);
  const [sound, setSound] = useState(false);

  const waits = hydrated && filmWaitsForTap({ reducedMotion: reduced, ...connection() });
  const loaded = hydrated && (wanted !== null || (near && !waits));
  const playing = loaded && inView && !refused && (wanted === "play" || (wanted === null && !waits));

  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const nearly = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      setNear(true);
      nearly.disconnect();
    }, { rootMargin: "400px 0px" });
    const seen = new IntersectionObserver((entries) => setInView((entries.at(-1)?.intersectionRatio ?? 0) >= 0.5), { threshold: [0, 0.5] });
    nearly.observe(el);
    seen.observe(el);
    return () => {
      nearly.disconnect();
      seen.disconnect();
    };
  }, []);

  const start = useCallback(async (film: HTMLVideoElement) => {
    try {
      await film.play();
    } catch (error) {
      // An abort is our own pause. Anything else means the browser wants a tap first.
      if (!(error instanceof DOMException && error.name === "AbortError")) setRefused(true);
    }
  }, []);

  useEffect(() => {
    const film = video.current;
    if (!film) return;
    if (playing) void start(film);
    else film.pause();
  }, [playing, start]);

  // React does not write the attribute, and browsers only let a film start by itself when it is muted.
  const attach = useCallback((film: HTMLVideoElement | null) => {
    if (film) film.muted = true;
    video.current = film;
  }, []);

  function play() {
    setWanted("play");
    setRefused(false);
    // Inside the tap, because some browsers only allow it there.
    if (video.current) void start(video.current);
  }
  function toggleSound() {
    const film = video.current;
    if (!film) return;
    film.muted = sound;
    setSound(!sound);
    if (!sound) play();
  }

  const stopped = !loaded || refused || wanted === "pause" || (waits && wanted === null);
  return (
    <section aria-labelledby="film-title" className="page-bleed bg-pale py-10 md:py-16">
      <h2 id="film-title" className="headline text-section">One game. One passion.</h2>
      <p className="mt-1 mb-6 text-muted">{waits ? "Press Play to watch. Tap for sound." : "Plays silently as you scroll to it. Tap for sound."}</p>
      <div
        ref={box} data-testid="film"
        className="night relative mx-auto aspect-[772/576] w-[min(100%,900px,calc(85svh*772/576))] overflow-hidden rounded-card bg-[#000]!"
      >
        {loaded ? (
          <video
            ref={attach} src="/media/intro.mp4" poster={STILL} {...SIZE} muted loop playsInline preload="auto" className="size-full object-contain"
            aria-label="Season 1 film: old school photos, then the words Boots and Brotherhood Cup, 1 January 2027"
            onTimeUpdate={(e) => {
              if (e.currentTarget.currentTime >= END_S) e.currentTarget.currentTime = 0;
            }}
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- already the right size
          <img src={STILL} {...SIZE} alt="The old school team resting on the pitch" loading="lazy" className="size-full object-contain" />
        )}
        {hydrated && (
          <div className="absolute inset-x-3 bottom-3 flex justify-between gap-3">
            {stopped && (waits || wanted !== null || refused) ? (
              <Button onClick={play}>Play film</Button>
            ) : loaded ? (
              <Button variant="quiet" className="bg-navy!" onClick={() => setWanted("pause")}>Pause film</Button>
            ) : <span />}
            {loaded && <Button onClick={toggleSound}>{sound ? "Turn sound off" : "Turn sound on"}</Button>}
          </div>
        )}
      </div>
    </section>
  );
}

function connection() {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return { saveData: c?.saveData ?? false, effectiveType: c?.effectiveType };
}
