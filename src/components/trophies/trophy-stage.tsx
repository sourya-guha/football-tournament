"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { AwardInfo } from "../awards/kinds";
import styles from "./trophies.module.css";

const HOW = {
  loading: "Getting the 3D trophy ready.",
  "3d": "Drag the trophy to turn it. Double tap to put it back.",
  picture: "It can't be shown in 3D here, so this is its picture.",
};

/** The trophy's picture at once, then the 3D trophy over it. If 3D can't be shown, the picture simply stays. `children` go between it and the hint. */
export function TrophyStage({ info: { kind, name, picture }, children }: { info: AwardInfo; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState<keyof typeof HOW>("loading");

  useEffect(() => {
    let gone = false;
    let remove: (() => void) | null = null;
    // Not a normal import: Three.js is large, and only these pages need it.
    import("./viewer")
      .then(({ mountTrophy }) => {
        if (gone || !box.current) return;
        remove = mountTrophy(box.current, kind, name, () => setShown("picture"));
        setShown(remove ? "3d" : "picture");
      })
      .catch(() => {
        if (!gone) setShown("picture");
      });
    return () => {
      gone = true;
      remove?.();
    };
  }, [kind, name]);

  return (
    <>
      <div data-testid="trophy-stage" data-shown={shown} className={styles.stage}>
        <Image {...picture} alt={`${name} trophy`} unoptimized preload draggable={false} className={styles.picture} />
        <i aria-hidden className={styles.fog} />
        <div ref={box} className={styles.model} />
        <i aria-hidden className={styles.haze} />
      </div>
      {children}
      <p className="text-muted">{HOW[shown]}</p>
    </>
  );
}
