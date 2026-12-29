"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { myGambleAction } from "@/app/captain/actions";
import { useLive } from "@/components/live/live-provider";
import { Button, cx, formatKickoff, StatusMessage } from "@/components/ui";
import type { ServerResult } from "@/lib/server/errors";
import type { MyGamble } from "@/lib/server/gambles";
import type { Match, Pick, Team } from "@/lib/types";

const PICKS: Record<Pick, string> = { win: "We win", loss: "We lose" };
const POINTS = [["Right", "+1"], ["Wrong", "\u22121"], ["Drawn match", "\u22121"]] as const;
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
  const locked = snapshot.matches.some((m) => m.h1StartedAt !== null);
  // Only a gamble that a walkover cancelled may be placed again after the first kickoff.
  const replaceable = matches.some((m) => m.walkoverWinnerId !== null);
  // The server is asked again at the first kickoff and whenever one of the team's matches moves on: it may have locked or cancelled the gamble.
  const progress = String(locked) + matches.map((m) => `${m.status}${m.walkoverWinnerId ?? ""}`).join();
  useEffect(() => {
    let current = true;
    myGambleAction().then((r) => { if (current && r.ok) setGamble(r.data); }).catch(() => {});
    return () => { current = false; };
  }, [progress]);

  const match = matches.find((m) => m.id === gamble?.matchId);
  const published = snapshot.openedGambles.find((g) => g.teamId === team.id && g.matchId === gamble?.matchId);
  const pick = published?.pick ?? gamble?.pick;

  let body: ReactNode;
  if (!gamble && locked && !replaceable) {
    body = <StatusMessage>Gambles locked when the first match kicked off. You didn&apos;t place one, so your team loses 1 point after its last group match.</StatusMessage>;
  } else if (!gamble || !match || (changing && gamble.canChange && !locked && match.status === "scheduled")) {
    body = (
      <GambleForm
        team={team}
        teams={snapshot.teams}
        matches={matches}
        replacing={!!gamble}
        lastWord={locked}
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
        <p className="text-lg">
          {opponentTitle(match, team, snapshot.teams)}
          {pick && <>: <strong>{PICKS[pick]}</strong></>}
        </p>
        {!pick && <p className="max-w-prose text-muted">Your pick isn&apos;t shown, because this account&apos;s password was set by an admin or changed after you saved it. Whoever did that could look.</p>}
        {published ? <StatusMessage tone="success">Opened. Everyone can see it now.</StatusMessage>
          : match.status === "scheduled" && (locked || !gamble.canChange) ? (
            <StatusMessage>Locked. The first match has kicked off, so it can&apos;t be changed. An admin opens it at half time of Match {match.id}.</StatusMessage>
          ) : match.status === "scheduled" ? (
            <>
              <StatusMessage tone="success">Sealed. You can change it until the first match kicks off. An admin opens it at half time.</StatusMessage>
              <Button variant="quiet" className="self-start" onClick={() => { setJustSealed(false); setChanging(true); }}>Change my gamble</Button>
            </>
          ) : match.status === "finished" ? <StatusMessage>Your gamble is being opened.</StatusMessage>
          : <StatusMessage>Locked. The admin announces it on the ground at half time. Everyone sees it here at full time.</StatusMessage>}
      </div>
    );
  }

  return (
    <section aria-labelledby="gamble-title">
      <h2 id="gamble-title" className="mb-3 headline text-2xl">Your gamble</h2>
      {body}
    </section>
  );
}

function opponentTitle(match: Match, team: Team, teams: Team[]): string {
  const id = match.homeTeamId === team.id ? match.awayTeamId : match.homeTeamId;
  return `Match ${match.id}, against ${teams.find((t) => t.id === id)?.name ?? "to be decided"}`;
}

function GambleForm({ team, teams, matches, replacing, lastWord, initialMatchId, onCancel, onSealed }: {
  team: Team;
  teams: Team[];
  matches: Match[];
  replacing: boolean;
  /** The tournament has kicked off, so what is sealed now can never be changed. */
  lastWord: boolean;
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

  const option = "flex min-h-14 cursor-pointer items-center gap-3 rounded-control border border-muted bg-page px-3 py-2 font-semibold has-checked:border-action has-checked:bg-surface has-checked:outline-1 has-checked:outline-action has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-action";
  return (
    <form onSubmit={seal} className="flex flex-col gap-6">
      <p className="max-w-prose text-muted">
        Every captain gambles once, on one group match.
        Everyone can see that you&apos;ve gambled. Your match and your pick stay secret until half time. Then the admin announces them on the ground.
      </p>
      {error && <StatusMessage tone="error">{error}</StatusMessage>}
      {!replacing && !lastWord && <StatusMessage>Place it before the first match of the tournament kicks off. After that gambles are locked, and without one you lose 1 point.</StatusMessage>}
      {lastWord && <StatusMessage>A walkover cancelled your gamble, so you may place a new one. You can&apos;t change it after you seal it.</StatusMessage>}
      <fieldset>
        <legend className="mb-2 headline text-xl">Which match?</legend>
        <div className="flex flex-col gap-2">
          {open.map((m) => (
            <label key={m.id} className={option}>
              <input type="radio" name="match" className="size-5 accent-royal" checked={matchId === m.id} onChange={() => setMatchId(m.id)} />
              <span className="min-w-0 flex-1">{opponentTitle(m, team, teams)}</span>
              <span className="figures text-lg text-muted">{formatKickoff(snapshot.schedule.find((s) => s.matchId === m.id)?.expectedAt ?? m.plannedAt)}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 headline text-xl">What happens?</legend>
        <div className="grid grid-cols-2 gap-2">
          {(["win", "loss"] as const).map((p) => (
            <label key={p} className={option}>
              <input type="radio" name="pick" className="size-5 accent-royal" checked={pick === p} onChange={() => setPick(p)} />
              {PICKS[p]}
            </label>
          ))}
        </div>
        <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
          {POINTS.map(([label, points]) => (
            <div key={label} className="flex flex-col-reverse py-1">
              <dt className="text-sm text-muted">{label}</dt>
              <dd className={cx("figures text-2xl", points === "+1" ? "text-good" : "text-bad")}>{points}</dd>
            </div>
          ))}
        </dl>
      </fieldset>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={!chosen || !pick} loading={busy}>{busy ? "Sealing" : "Seal my gamble"}</Button>
        {onCancel && <Button variant="quiet" onClick={onCancel}>Keep the old one</Button>}
      </div>
    </form>
  );
}
