"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { myGambleAction } from "@/app/captain/actions";
import { useLive } from "@/components/live/live-provider";
import { Button, formatKickoff, StatusMessage } from "@/components/ui";
import type { ServerResult } from "@/lib/server/errors";
import type { MyGamble } from "@/lib/server/gambles";
import type { Match, Pick, Team } from "@/lib/types";

const PICKS: Record<Pick, string> = { win: "We win", loss: "We lose" };
const CONNECTION = "We couldn't reach the server. Check your connection and try again.";

export function GamblePanel({ team, initial, renderSealed, onSaved }: {
  team: Team;
  initial: MyGamble | null;
  /** Draws the sealing animation once, right after a gamble is saved. */
  renderSealed?: (pick: Pick) => ReactNode;
  onSaved?: () => void;
}) {
  const { snapshot } = useLive();
  const [gamble, setGamble] = useState(initial);
  const [changing, setChanging] = useState(false);
  const [justSealed, setJustSealed] = useState(false);

  const matches = snapshot.matches.filter((m) => m.stage === "group" && (m.homeTeamId === team.id || m.awayTeamId === team.id));
  // The server is asked again whenever one of the team's matches moves on: it may have locked or cancelled the gamble.
  const progress = matches.map((m) => `${m.status}${m.walkoverWinnerId ?? ""}`).join();
  useEffect(() => {
    let current = true;
    myGambleAction().then((r) => { if (current && r.ok) setGamble(r.data); }).catch(() => {});
    return () => { current = false; };
  }, [progress]);

  const match = matches.find((m) => m.id === gamble?.matchId);
  const published = snapshot.openedGambles.find((g) => g.teamId === team.id && g.matchId === gamble?.matchId);
  const pick = published?.pick ?? gamble?.pick;

  let body: ReactNode;
  if (!gamble || !match || (changing && match.status === "scheduled")) {
    body = (
      <GambleForm
        team={team}
        teams={snapshot.teams}
        matches={matches}
        replacing={!!gamble}
        initialMatchId={gamble?.matchId}
        onCancel={gamble ? () => setChanging(false) : undefined}
        onSealed={(saved) => {
          setGamble(saved);
          setChanging(false);
          setJustSealed(true);
          onSaved?.();
        }}
      />
    );
  } else {
    body = (
      <div className="flex flex-col gap-4">
        {justSealed && pick && match.status === "scheduled" && renderSealed?.(pick)}
        <p>
          {opponentTitle(match, team, snapshot.teams)}
          {pick && <>: <strong>{PICKS[pick]}</strong></>}
        </p>
        {published ? <StatusMessage tone="success">Opened. Everyone can see it now.</StatusMessage>
          : match.status === "scheduled" ? (
            <>
              <StatusMessage tone="success">Sealed. You can change it until kickoff. An organizer opens it at half time.</StatusMessage>
              <Button variant="quiet" className="self-start" onClick={() => { setJustSealed(false); setChanging(true); }}>Change my gamble</Button>
            </>
          ) : match.status === "first_half" || match.status === "half_time" ? <StatusMessage>Locked. An organizer opens it at half time.</StatusMessage>
          : <StatusMessage>Your gamble is being opened.</StatusMessage>}
      </div>
    );
  }

  return (
    <section aria-labelledby="gamble-title">
      <h2 id="gamble-title" className="mb-3 font-display text-xl font-semibold">Your gamble</h2>
      {body}
    </section>
  );
}

function opponentTitle(match: Match, team: Team, teams: Team[]): string {
  const id = match.homeTeamId === team.id ? match.awayTeamId : match.homeTeamId;
  return `Match ${match.id}, against ${teams.find((t) => t.id === id)?.name ?? "to be decided"}`;
}

function GambleForm({ team, teams, matches, replacing, initialMatchId, onCancel, onSealed }: {
  team: Team;
  teams: Team[];
  matches: Match[];
  replacing: boolean;
  initialMatchId?: number;
  onCancel?: () => void;
  onSealed: (saved: MyGamble) => void;
}) {
  const { snapshot } = useLive();
  const [matchId, setMatchId] = useState<number | null>(initialMatchId ?? null);
  const [pick, setPick] = useState<Pick | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = matches.filter((m) => m.status === "scheduled");
  const chosen = open.find((m) => m.id === matchId);

  if (open.length === 0) return <p>All your group matches have started, so there is nothing left to gamble on.</p>;

  async function seal(e: FormEvent) {
    e.preventDefault();
    if (busy || !chosen || !pick) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/captain/gamble", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId: chosen.id, pick }),
      });
      const saved = (await response.json()) as ServerResult<MyGamble>;
      if (!saved.ok) return setError(saved.error);
      onSealed(saved.data);
    } catch {
      setError(CONNECTION);
    } finally {
      setBusy(false);
    }
  }

  const option = "flex min-h-14 cursor-pointer items-center gap-3 border border-dust/40 bg-cloth px-3 py-2 has-checked:border-gold has-checked:bg-cloth-raised has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-gold";
  return (
    <form onSubmit={seal} className="flex flex-col gap-6">
      <p className="max-w-prose text-dust">
        Every captain gambles once, on one group match. Right adds 1 point, wrong takes 1 away, and a draw changes nothing.
        Everyone can see that you&apos;ve gambled. Your match and your pick stay secret until an organizer opens the gamble at half time.
      </p>
      {error && <StatusMessage tone="error">{error}</StatusMessage>}
      {open.length === 1 && !replacing && <StatusMessage>This is your last chance. Without a gamble you lose 1 point.</StatusMessage>}
      <fieldset>
        <legend className="mb-2 font-semibold">Which match?</legend>
        <div className="flex flex-col gap-2">
          {open.map((m) => (
            <label key={m.id} className={option}>
              <input type="radio" name="match" className="size-5 accent-gold" checked={matchId === m.id} onChange={() => setMatchId(m.id)} />
              <span className="min-w-0 flex-1">{opponentTitle(m, team, teams)}</span>
              <span className="text-dust">{formatKickoff(snapshot.schedule.find((s) => s.matchId === m.id)?.expectedAt ?? m.plannedAt)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 font-semibold">What happens?</legend>
        <div className="grid grid-cols-2 gap-2">
          {(["win", "loss"] as const).map((p) => (
            <label key={p} className={option}>
              <input type="radio" name="pick" className="size-5 accent-gold" checked={pick === p} onChange={() => setPick(p)} />
              {PICKS[p]}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={!chosen || !pick} loading={busy}>{busy ? "Sealing" : "Seal my gamble"}</Button>
        {onCancel && <Button variant="quiet" onClick={onCancel}>Keep the old one</Button>}
      </div>
    </form>
  );
}
