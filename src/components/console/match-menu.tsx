"use client";

import { useState } from "react";
import { halfLengthAction, undoMatchAction, walkoverAction } from "@/app/console/actions";
import { Button, Sheet, StatusMessage } from "@/components/ui";
import type { MatchStage } from "@/lib/tournament";
import type { Match } from "@/lib/types";
import { undoTarget } from "./merge";
import { useConnection, useStore, type MatchView } from "./provider";
import type { ActResult } from "./types";
import { PAD_EVENTS, POSSESSION_KEY, TEAM_KEYS } from "./shortcuts";

const UNDO: Record<MatchStage, { label: string; text: string } | null> = {
  scheduled: { label: "Undo the start of the match", text: "The match goes back to not started, and every event recorded so far is undone. Gambles stay locked: captains cannot change them." },
  first_half: { label: "Go back to the first half", text: "The clock carries on from the original kickoff, as if half time was never called. Gambles stay locked, and any already opened stay open." },
  half_time: { label: "Go back to half time", text: "The second half has not started any more, but opened gambles stay open." },
  second_half: { label: "Go back to the second half", text: "The clock carries on as if full time was never called. Gambles stay locked." },
  golden_wait: { label: "Undo the start of the Golden Period", text: "The match waits at full time again. Anything recorded in the Golden Period is undone." },
  golden: { label: "Go back to the Golden Period", text: "The clock carries on as if it never ended. Kicks from a shootout are undone." },
  penalties: { label: "Go back to penalties", text: "More kicks can be recorded, or existing ones corrected. Gambles stay locked." },
  finished: null,
};

/** Rare and serious actions, each with its own confirmation. */
export function MatchMenu({ view }: { view: MatchView }) {
  const store = useStore();
  const { connected, items } = useConnection();
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState<"undo" | { winner: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { match, home, away } = view;
  const target = undoTarget(match);
  const undo = target && UNDO[target];
  const unsent = items.some((i) => i.matchId === match.id && i.state === "waiting");
  const blocked = !connected ? "These need a connection." : unsent ? "Wait until your saved events have been sent." : null;

  function close() {
    setOpen(false);
    setAsking(null);
    setError(null);
  }
  async function run(work: () => Promise<ActResult<Match>>) {
    setBusy(true);
    const result = await work();
    setBusy(false);
    if (!result.ok) return setError(result.error);
    store.mergeMatch(result.data);
    void store.refresh(match.id); // undoing can also undo events
    close();
  }
  const expected = { matchId: match.id, expectedVersion: match.version };
  const winner = asking && asking !== "undo" ? (asking.winner === home?.id ? home : away) : null;

  return (
    <>
      <Button size="console" variant="quiet" onClick={() => setOpen(true)}>More</Button>
      <Sheet open={open} onClose={close} title={asking === "undo" ? (undo?.label ?? "") : winner ? "Walkover" : "More"}>
        <div className="flex flex-col gap-6">
          {error && <StatusMessage tone="error">{error}</StatusMessage>}
          {blocked && <StatusMessage>{blocked}</StatusMessage>}
          {asking === "undo" && undo ? (
            <Confirm text={undo.text} label={undo.label} busy={busy} disabled={!!blocked} onBack={() => setAsking(null)}
              onConfirm={() => void run(() => store.act(match.id, () => undoMatchAction(expected)))} />
          ) : winner ? (
            <Confirm
              text={`${winner.name} win 3-0 and the match ends now. Anything recorded in it no longer counts. Gambles on this match are cancelled, and those captains may gamble again if they have a match left.`}
              label={`Award it to ${winner.name}`} busy={busy} disabled={!!blocked} onBack={() => setAsking(null)}
              onConfirm={() => void run(() => store.act(match.id, () => walkoverAction({ ...expected, winnerTeamId: winner.id })))} />
          ) : (
            <>
              {undo && <Button size="console" variant="quiet" disabled={!!blocked} onClick={() => setAsking("undo")}>{undo.label}</Button>}
              {match.status !== "finished" && home && away && (
                <section>
                  <h3 className="mb-2 font-semibold">Walkover: who gets the win?</h3>
                  <div className="grid grid-cols-2 gap-2">
                    {[home, away].map((t) => (
                      <Button key={t.id} size="console" variant="quiet" disabled={!!blocked} onClick={() => setAsking({ winner: t.id })}>{t.name}</Button>
                    ))}
                  </div>
                </section>
              )}
              {match.status === "scheduled" && match.stage === "group" && (
                <section>
                  <h3 className="mb-2 font-semibold">Minutes in each half</h3>
                  <div className="flex items-center gap-4">
                    {[-1, 1].map((step) => (
                      <Button key={step} size="console" variant="quiet" loading={busy} disabled={!!blocked || match.halfLengthS + step * 60 < 60} className="w-20"
                        aria-label={step < 0 ? "One minute less" : "One minute more"}
                        onClick={async () => {
                          setBusy(true);
                          const result = await store.act(match.id, () => halfLengthAction({ matchId: match.id, seconds: match.halfLengthS + step * 60 }));
                          setBusy(false);
                          if (result.ok) store.mergeMatch(result.data);
                          else setError(result.error);
                        }}>{step < 0 ? "−1" : "+1"}</Button>
                    )).toSpliced(1, 0, <span key="now" className="figures w-12 text-center text-xl">{match.halfLengthS / 60}</span>)}
                  </div>
                </section>
              )}
              <section>
                <h3 className="mb-2 font-semibold">Keyboard</h3>
                <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
                  {[...PAD_EVENTS.map((e) => [e.key, e.label]), ["1 to 6", "Players on the left"], ["7 to =", "Players on the right"],
                    [`${TEAM_KEYS.home} and ${TEAM_KEYS.away}`, "Whole team, left and right"], [POSSESSION_KEY, "Ball changes sides"], ["Esc", "Cancel or skip"], ["Ctrl+Z", "Undo your last event"]].map(([key, label]) => (
                    <div key={key} className="flex gap-2"><dt className="figures w-16 shrink-0">{key}</dt><dd>{label}</dd></div>
                  ))}
                </dl>
              </section>
            </>
          )}
        </div>
      </Sheet>
    </>
  );
}

export function Confirm({ text, label, busy, disabled = false, back = "Go back", onBack, onConfirm }: {
  text: string; label: string; busy: boolean; disabled?: boolean; back?: string; onBack: () => void; onConfirm: () => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      <p>{text}</p>
      <div className="flex flex-wrap gap-2">
        <Button size="console" variant="quiet" autoFocus onClick={onBack}>{back}</Button>
        <Button size="console" variant="danger" loading={busy} disabled={disabled} onClick={onConfirm}>{label}</Button>
      </div>
    </div>
  );
}
