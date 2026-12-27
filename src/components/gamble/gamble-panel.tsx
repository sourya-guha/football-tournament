"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { myGambleAction, openMyGambleAction, saveGambleAction } from "@/app/captain/actions";
import { useLive } from "@/components/live/live-provider";
import { Button, Field, formatKickoff, Input, StatusMessage } from "@/components/ui";
import { generateCode, openGamble, sealGamble } from "@/lib/gamble/crypto";
import { getCode, saveCode } from "@/lib/gamble/code-store";
import type { MyGamble } from "@/lib/server/gambles";
import type { Match, Pick, Team } from "@/lib/types";

const PICKS: Record<Pick, string> = { win: "We win", loss: "We lose" };
const CONNECTION = "We couldn't reach the server. Check your connection and try again.";

/** What this phone knows about the captain's envelope. The server never has either of these. */
interface Known { code: string; pick: Pick }

export function GamblePanel({ team, initial, renderSealed, onSaved }: {
  team: Team;
  initial: MyGamble | null;
  /** Draws the sealing animation once, right after a gamble is saved. */
  renderSealed?: (pick: Pick) => ReactNode;
  onSaved?: () => void;
}) {
  const { snapshot } = useLive();
  const [gamble, setGamble] = useState(initial);
  const [known, setKnown] = useState<{ for: string; value: Known | null } | null>(null);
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

  // Shows the captain their own choice by opening the envelope here, with the code kept on this phone.
  const ciphertext = gamble?.sealed.ciphertext;
  useEffect(() => {
    if (!gamble || known?.for === ciphertext) return;
    let current = true;
    const { matchId, sealed } = gamble;
    const code = getCode(matchId, team.id, sealed.ciphertext);
    const opened = code ? openGamble({ matchId, teamId: team.id, code, sealed }) : Promise.resolve(null);
    void opened.then((pick) => {
      if (current) setKnown({ for: sealed.ciphertext, value: code && pick ? { code, pick } : null });
    });
    return () => { current = false; };
  }, [gamble, ciphertext, known, team.id]);

  const match = matches.find((m) => m.id === gamble?.matchId);
  const mine = known && known.for === ciphertext ? known.value : null;
  const published = snapshot.openedGambles.find((g) => g.teamId === team.id && g.matchId === gamble?.matchId);
  const openedPick = gamble?.openedPick ?? published?.pick ?? null;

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
        onSealed={(saved, value) => {
          setGamble(saved);
          setKnown({ for: saved.sealed.ciphertext, value });
          setChanging(false);
          setJustSealed(true);
          onSaved?.();
        }}
      />
    );
  } else {
    const title = opponentTitle(match, team, snapshot.teams);
    body = (
      <div className="flex flex-col gap-4">
        {justSealed && mine && match.status === "scheduled" && renderSealed?.(mine.pick)}
        <p>
          {title}
          {(openedPick ?? mine?.pick) && <>: <strong>{PICKS[(openedPick ?? mine!.pick)]}</strong></>}
        </p>
        {match.status === "scheduled" && (
          <>
            <StatusMessage tone="success">Sealed. You can change it until kickoff.</StatusMessage>
            <CodeCard code={mine?.code ?? null} checked={known?.for === ciphertext} />
            <Button variant="quiet" className="self-start" onClick={() => { setJustSealed(false); setChanging(true); }}>Change my gamble</Button>
          </>
        )}
        {match.status === "first_half" && (
          <>
            <StatusMessage>Locked. Open it at half time, before the second half starts, or you lose 1 point.</StatusMessage>
            <CodeCard code={mine?.code ?? null} checked={known?.for === ciphertext} />
          </>
        )}
        {match.status === "half_time" && !openedPick && (
          <OpenForm
            key={mine?.code ?? "typed"}
            team={team}
            matchId={match.id}
            code={mine?.code ?? null}
            onOpened={(pick) => setGamble({ ...gamble, openedPick: pick })}
          />
        )}
        {openedPick && <StatusMessage tone="success">Opened. Everyone can see it now.</StatusMessage>}
        {!openedPick && ["second_half", "penalties", "finished"].includes(match.status) && (
          <StatusMessage tone="error">This gamble wasn&apos;t opened at half time, so it costs 1 point.</StatusMessage>
        )}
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
  onSealed: (saved: MyGamble, known: Known) => void;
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
      const code = generateCode();
      const sealed = await sealGamble({ matchId: chosen.id, teamId: team.id, pick, code });
      // Kept before it is sent, so a lost reply can't lose the code.
      saveCode(chosen.id, team.id, { ciphertext: sealed.ciphertext, code });
      const saved = await saveGambleAction({ matchId: chosen.id, ...sealed });
      if (!saved.ok) return setError(saved.error);
      onSealed(saved.data, { code, pick });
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
        Everyone can see that you&apos;ve gambled. Your match and your pick stay secret until half time.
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

function CodeCard({ code, checked }: { code: string | null; checked: boolean }) {
  const [copied, setCopied] = useState(false);
  if (!checked) return <p className="text-dust">Looking for your code on this phone</p>;
  if (!code) {
    return <StatusMessage>Your code isn&apos;t on this device. Use the phone you sealed it with, or the code you wrote down.</StatusMessage>;
  }
  return (
    <div className="bg-cloth px-4 py-4">
      <p className="text-dust">Your secret code</p>
      <p className="figures my-1 text-3xl text-gold-light select-all" data-testid="gamble-code">{code}</p>
      <p className="mb-3">Write this down. Nobody can recover it.</p>
      <Button
        variant="quiet"
        onClick={() => navigator.clipboard?.writeText(code).then(() => setCopied(true), () => setCopied(false))}
      >
        {copied ? "Copied" : "Copy code"}
      </Button>
    </div>
  );
}

function OpenForm({ team, matchId, code, onOpened }: { team: Team; matchId: number; code: string | null; onOpened: (pick: Pick) => void }) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function open(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await openMyGambleAction({ matchId, teamId: team.id, code: code ?? typed });
      if (result.ok) onOpened(result.data.pick);
      else setError(result.error);
    } catch {
      setError(CONNECTION);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={open} className="flex flex-col items-start gap-4">
      <p>It&apos;s half time. Open your gamble before the second half starts, or you lose 1 point.</p>
      {!code && (
        <Field label="Your secret code" className="w-full">
          {(p) => <Input {...p} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} required maxLength={12} />}
        </Field>
      )}
      {error && <StatusMessage tone="error" className="w-full">{error}</StatusMessage>}
      <Button type="submit" size="console" loading={busy}>{busy ? "Opening" : "Open my gamble"}</Button>
    </form>
  );
}
