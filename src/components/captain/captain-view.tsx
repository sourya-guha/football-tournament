"use client";

import { useState } from "react";
import { useLive } from "@/components/live/live-provider";
import { GambleList } from "@/components/gamble/gamble-list";
import { GamblePanel } from "@/components/gamble/gamble-panel";
import { SealGamble } from "@/components/motion";
import { TeamName } from "@/components/ui";
import type { MyGamble } from "@/lib/server/gambles";
import type { GambleState, Player } from "@/lib/types";
import { SquadPanel } from "./squad-panel";

export function CaptainView({ teamId, players: initial, gamble }: { teamId: number; players: Player[]; gamble: MyGamble | null }) {
  const { snapshot } = useLive();
  const [players, setPlayers] = useState(initial);
  // The live data is a few seconds behind the captain's own tap.
  const [justSealed, setJustSealed] = useState(false);
  const gambles = snapshot.gambles.map((g): GambleState => (justSealed && g.teamId === teamId && g.status === "not_gambled" ? { ...g, status: "sealed" } : g));
  const team = snapshot.teams.find((t) => t.id === teamId);
  if (!team) return null;
  const locked = snapshot.matches.some((m) => m.status !== "scheduled");
  return (
    <>
      <h1 className="mb-8 font-display text-2xl font-bold md:text-3xl">
        <TeamName team={team} shirtSize={36} />
      </h1>
      <div className="grid gap-12 lg:grid-cols-[5fr_6fr] lg:gap-16">
        <div className="flex flex-col gap-10">
          <GamblePanel
            team={team} initial={gamble} renderSealed={(pick) => <SealGamble team={team} pick={pick} />}
            onSaved={() => setJustSealed(true)}
          />
          <section aria-labelledby="gambles-title">
            <h2 id="gambles-title" className="mb-3 font-display text-xl font-semibold">All gambles</h2>
            <GambleList teams={snapshot.teams} gambles={gambles} className="lg:grid-cols-1" />
          </section>
        </div>
        <SquadPanel teamId={teamId} players={players} onChange={setPlayers} locked={locked} />
      </div>
    </>
  );
}
