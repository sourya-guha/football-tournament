"use client";

import { useState, type ReactNode } from "react";
import { useLive } from "@/components/live/live-provider";
import { GambleList } from "@/components/gamble/gamble-list";
import { GamblePanel } from "@/components/gamble/gamble-panel";
import { SealGamble } from "@/components/motion";
import { cx, Icon, teamPaint, TeamShirt } from "@/components/ui";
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
  const paint = teamPaint(team);
  const mine = gambles.find((g) => g.teamId === teamId);
  const squadReady = players.length >= 6 && players.some((p) => p.position === "GK");
  const locked = snapshot.matches.some((m) => m.status !== "scheduled");
  return (
    <>
      <header style={paint.style} className={cx("mb-10 rounded-card border-2 bg-team px-4 py-5 text-team-ink md:px-6 md:py-6", paint.pale ? "border-line" : "border-team")}>
        <div className="flex items-center gap-3 md:gap-4">
          <TeamShirt team={team} ground={paint.ground} size={52} />
          <h1 className="headline min-w-0 text-section break-words">{team.name}</h1>
        </div>
        <ul aria-label="To do" className="mt-4 flex flex-wrap gap-x-8">
          <Todo href="#gamble-title" done={!!mine && mine.status !== "not_gambled"}>{gambleTodo(mine, snapshot.matches.some((m) => m.h1StartedAt !== null))}</Todo>
          <Todo href="#squad-title" done={squadReady}>
            {squadReady ? `Squad ready: ${players.length} players` : locked ? "The squad is not complete" : "Finish your squad"}
          </Todo>
        </ul>
      </header>
      <div className="grid gap-12 lg:grid-cols-[5fr_6fr] lg:gap-16">
        <div className="flex flex-col gap-10">
          <GamblePanel
            team={team} initial={gamble} renderSealed={(pick) => <SealGamble team={team} pick={pick} />}
            onSaved={() => setJustSealed(true)}
          />
          <section aria-labelledby="gambles-title">
            <h2 id="gambles-title" className="mb-3 headline text-2xl">All gambles</h2>
            <GambleList teams={snapshot.teams} gambles={gambles} narrow />
          </section>
        </div>
        <SquadPanel teamId={teamId} players={players} onChange={setPlayers} locked={locked} />
      </div>
    </>
  );
}

/** What the captain still has to do about the gamble, without naming its match or pick. */
function gambleTodo(gamble: GambleState | undefined, locked: boolean): string {
  if (gamble?.status === "opened") return "Gamble open to everyone";
  if (gamble?.status === "sealed") return "Gamble placed";
  return locked || gamble?.result === "missed" ? "No gamble was placed" : "Place your gamble";
}

function Todo({ href, done, children }: { href: string; done: boolean; children: ReactNode }) {
  return (
    <li>
      <a href={href} className="inline-flex min-h-tap items-center gap-2 font-bold underline-offset-4 outline-current hover:underline">
        <Icon name={done ? "check" : "arrow"} size={22} />
        {children}
      </a>
    </li>
  );
}
