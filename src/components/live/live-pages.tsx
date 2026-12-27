"use client";

import { useState } from "react";
import type { MatchDetail } from "@/lib/match-detail";
import { FINAL } from "@/lib/tournament/bracket";
import type { LiveSnapshot, Match, Player } from "@/lib/types";
import { ChampionOnce, GambleReveal, gambleId, Intro, useGoals, useOncePerEvent } from "../motion";
import { LiveView, MatchView, MatchesView, TableView, expectedAt, sidesOf, type MatchTab } from "../views";
import { isLive, teamOf, winnerOf } from "../views/helpers";
import { useLive } from "./live-provider";
import { useMatchDetail } from "./use-match-detail";

/* Each view with live data. All of them need LiveProvider above. */

const useLiveProps = () => {
  const { snapshot, offsetMs, staleSinceMs, epoch } = useLive();
  return { snapshot, offsetMs, stale: staleSinceMs !== null, epoch };
};

const NO_EVENTS: never[] = [];

/** What animates on a scoreboard: goals as they come in, and gambles opened during this match's half time. */
function useMatchMoments(match: Match | undefined, snapshot: LiveSnapshot, epoch: number) {
  // Only the current match, so a late correction to an earlier one is never celebrated.
  const events = match && snapshot.current?.matchId === match.id ? snapshot.current.events : NO_EVENTS;
  const sides = match && sidesOf(match, snapshot);
  const goals = useGoals(events, sides?.home ?? null, sides?.away ?? null, match?.halfLengthS ?? 0, true, epoch);

  const opened = useOncePerEvent(snapshot.openedGambles.map(gambleId), true, epoch);
  const reveal = match?.status !== "half_time" ? [] : opened.flatMap((id) => {
    const gamble = snapshot.openedGambles.find((g) => g.matchId === match.id && gambleId(g) === id);
    const team = teamOf(snapshot.teams, gamble?.teamId);
    return gamble && team ? [{ id, team, pick: gamble.pick }] : [];
  });
  return { goals, gambleReveal: reveal.length > 0 && <GambleReveal gambles={reveal} className="mt-4" /> };
}

/** `championSquad` is only known here if the cup was already over when the page was made. */
export function LiveHome({ championSquad }: { championSquad: Player[] }) {
  const live = useLiveProps();
  const final = live.snapshot.matches.find((m) => m.id === FINAL);
  const championId = final ? winnerOf(final, live.snapshot.scores[FINAL]) : null;
  const detail = useMatchDetail(championId !== null && championSquad.length === 0 ? FINAL : null, live.snapshot);
  const squad = championSquad.length > 0 ? championSquad : (detail?.players ?? []);
  const players = squad.filter((p) => p.teamId === championId);
  const champion = teamOf(live.snapshot.teams, championId);
  const moments = useMatchMoments(live.snapshot.matches.find(isLive), live.snapshot, live.epoch);
  const [introOver, setIntroOver] = useState(false);
  return (
    <LiveView
      {...live} {...moments} championSquad={players}
      intro={<Intro onDone={() => setIntroOver(true)} />}
      championMoment={champion && <ChampionOnce key={champion.id} team={champion} players={players} ready={introOver} headingLevel="h1" />}
    />
  );
}

export function LiveTable() {
  return <TableView {...useLiveProps()} />;
}

export function LiveMatches() {
  return <MatchesView {...useLiveProps()} />;
}

export function LiveMatch({ initial, tab }: { initial: MatchDetail; tab?: MatchTab }) {
  const { snapshot, offsetMs, stale, epoch } = useLiveProps();
  const detail = useMatchDetail(initial.matchId, snapshot, initial) ?? initial;
  const match = snapshot.matches.find((m) => m.id === initial.matchId);
  const moments = useMatchMoments(match, snapshot, epoch);
  if (!match) return null;
  // The snapshot already carries this match's events while it is the current one, in step with its clock.
  const events = snapshot.current?.matchId === match.id ? snapshot.current.events : detail.events;
  return (
    <MatchView
      match={match} {...sidesOf(match, snapshot)} expectedAt={expectedAt(match, snapshot.schedule)} events={events}
      lineups={detail.lineups} players={[...detail.players, ...detail.formerPlayers]} gambles={snapshot.openedGambles}
      serverNow={snapshot.serverNow} offsetMs={offsetMs} stale={stale} tab={tab} {...moments}
    />
  );
}
