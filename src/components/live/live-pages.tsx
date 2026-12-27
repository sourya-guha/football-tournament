"use client";

import type { MatchDetail } from "@/lib/match-detail";
import { FINAL } from "@/lib/tournament/bracket";
import type { Player } from "@/lib/types";
import { LiveView, MatchView, MatchesView, TableView, expectedAt, sidesOf, type MatchTab } from "../views";
import { winnerOf } from "../views/helpers";
import { useLive } from "./live-provider";
import { useMatchDetail } from "./use-match-detail";

/* Each view with live data. All of them need LiveProvider above. */

const useLiveProps = () => {
  const { snapshot, offsetMs, staleSinceMs } = useLive();
  return { snapshot, offsetMs, stale: staleSinceMs !== null };
};

/** `championSquad` is only known here if the cup was already over when the page was made. */
export function LiveHome({ championSquad }: { championSquad: Player[] }) {
  const live = useLiveProps();
  const final = live.snapshot.matches.find((m) => m.id === FINAL);
  const championId = final ? winnerOf(final, live.snapshot.scores[FINAL]) : null;
  const detail = useMatchDetail(championId !== null && championSquad.length === 0 ? FINAL : null, live.snapshot);
  const squad = championSquad.length > 0 ? championSquad : (detail?.players ?? []);
  // Animations go in here: intro, goalMoment, gambleReveal, championMoment, afterFinal.
  return <LiveView {...live} championSquad={squad.filter((p) => p.teamId === championId)} />;
}

export function LiveTable() {
  return <TableView {...useLiveProps()} />;
}

export function LiveMatches() {
  return <MatchesView {...useLiveProps()} />;
}

export function LiveMatch({ initial, tab }: { initial: MatchDetail; tab?: MatchTab }) {
  const { snapshot, offsetMs, stale } = useLiveProps();
  const detail = useMatchDetail(initial.matchId, snapshot, initial) ?? initial;
  const match = snapshot.matches.find((m) => m.id === initial.matchId);
  if (!match) return null;
  // The snapshot already carries this match's events while it is the current one, in step with its clock.
  const events = snapshot.current?.matchId === match.id ? snapshot.current.events : detail.events;
  // Animations go in here: goalMoment, gambleReveal.
  return (
    <MatchView
      match={match} {...sidesOf(match, snapshot)} expectedAt={expectedAt(match, snapshot.schedule)} events={events}
      lineups={detail.lineups} players={[...detail.players, ...detail.formerPlayers]} gambles={snapshot.openedGambles}
      serverNow={snapshot.serverNow} offsetMs={offsetMs} stale={stale} tab={tab}
    />
  );
}
