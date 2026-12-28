"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "../motion/reduced-motion";
import { useHydrated } from "../motion/use-hydrated";
import { Button } from "../ui/button";
import { cx } from "../ui/cx";
import { filmWaitsForTap } from "./film-rules";
import styles from "./film.module.css";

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
  const box = useRef<HTMLElement>(null);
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
    <section aria-labelledby="film-title" ref={box} data-testid="film" className={cx("night page-bleed-x", styles.film)}>
      <div className={styles.picture}>
        {loaded ? (
          <video
            ref={attach} src="/media/film.mp4" poster={STILL} {...SIZE} muted loop playsInline preload="auto" className={styles.media}
            aria-label="Season 1 film: old school photos, then the words Boots and Brotherhood Cup, 1 January 2027"
            onTimeUpdate={(e) => {
              if (e.currentTarget.currentTime >= END_S) e.currentTarget.currentTime = 0;
            }}
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- already the right size
          <img src={STILL} {...SIZE} alt="The old school team resting on the pitch" loading="lazy" className={styles.media} />
        )}
      </div>
      <div className={styles.words}>
        <div className="gutter mx-auto flex w-full max-w-page flex-wrap items-end justify-between gap-x-8 gap-y-4 pb-8 md:px-6">
          <div>
            <h2 id="film-title" className="headline text-section">One game. One passion.</h2>
            {waits && <p className="mt-1 text-muted">Press Play to watch.</p>}
          </div>
          {hydrated && (
            <div className="flex flex-wrap gap-3">
              {stopped && (waits || wanted !== null || refused) ? (
                <Button onClick={play}>Play film</Button>
              ) : loaded ? (
                <Button variant="quiet" className="bg-page!" onClick={() => setWanted("pause")}>Pause film</Button>
              ) : null}
              {loaded && <Button onClick={toggleSound}>{sound ? "Turn sound off" : "Turn sound on"}</Button>}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function connection() {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return { saveData: c?.saveData ?? false, effectiveType: c?.effectiveType };
}
