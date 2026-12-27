"use client";

import { useEffect, useState, type ComponentProps } from "react";
import { ChampionMoment } from "./champion-moment";
import styles from "./cover.module.css";
import { useHydrated } from "./use-hydrated";

/** Holds the champion's team id, so a corrected result gets its own ceremony. */
const KEY = "bbc-champion-seen";
let seenHere: number | null = null;

function championSeen(teamId: number): boolean {
  if (seenHere === teamId) return true;
  try {
    return localStorage.getItem(KEY) === String(teamId);
  } catch {
    return false;
  }
}

function markChampionSeen(teamId: number) {
  seenHere = teamId;
  try {
    localStorage.setItem(KEY, String(teamId));
  } catch {
    // Blocked: remembered for this page load only.
  }
}

type Props = Omit<ComponentProps<typeof ChampionMoment>, "play"> & {
  /** False while something covers the page. The ceremony waits for it. */
  ready: boolean;
};

/** ChampionMoment, played once on each device. After that the finished screen is simply there. Give it the team's id as key. */
export function ChampionOnce(props: Props) {
  const hydrated = useHydrated();
  if (hydrated) return <Gate {...props} />;
  // The server can't know, so the script hides the finished screen from a device that is about to see it being built.
  const script = `try{if(localStorage.getItem("${KEY}")!=="${props.team.id}")document.currentScript.previousElementSibling.classList.add("${styles.wait}")}catch(e){}`;
  return (
    <>
      <div suppressHydrationWarning>
        <ChampionMoment {...props} play={false} />
      </div>
      <script dangerouslySetInnerHTML={{ __html: script }} />
    </>
  );
}

function Gate({ ready, ...props }: Props) {
  const teamId = props.team.id;
  const [play] = useState(() => !championSeen(teamId));
  useEffect(() => {
    if (play && ready) markChampionSeen(teamId);
  }, [play, ready, teamId]);
  if (play && !ready) {
    return (
      <div className="invisible">
        <ChampionMoment {...props} play={false} />
      </div>
    );
  }
  return <ChampionMoment {...props} play={play} />;
}
