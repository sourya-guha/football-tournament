"use client";

import Link from "next/link";
import { useState } from "react";
import { startMatchAction } from "@/app/console/actions";
import { AwardButton } from "@/components/awards/award-button";
import { Button, buttonClass, cx, EmptyState, HoldButton, matchLabel, Sheet } from "@/components/ui";
import { GOLDEN_PERIOD_S, matchOutcome, matchScore, stageOf } from "@/lib/tournament";
import { EventLog } from "./event-log";
import { ConsoleFrame } from "./frame";
import { HalfTimeGambles, OpenGamblesButton } from "./half-time-gambles";
import { LineupEditor, missingForTeam } from "./lineup-editor";
import { LivePad } from "./live-pad";
import { MatchBar } from "./match-bar";
import { HalfLengthPicker } from "./half-length";
import { Confirm, MatchMenu } from "./match-menu";
import { shootout } from "./merge";
import { Penalties } from "./penalties";
import { useConnection, useMatchView, useStore, type MatchView } from "./provider";
import { useRecorder, useShortcuts, type Recorder } from "./recorder";
import type { ConsoleState } from "./types";

export function MatchConsole({ matchId, initial, userName }: { matchId: number; initial: ConsoleState | null; userName: string | null }) {
  const view = useMatchView(matchId, initial);
  const live = view !== null && view.match.status !== "scheduled";
  return (
    <ConsoleFrame
      title={view ? matchLabel(view.match) : `Match ${matchId}`}
      back={{ href: "/console", label: "Matches" }}
      userName={userName}
      fit={live}
      view={view && { matchId, player: view.player, events: view.events }}
    >
      {!view ? (
        <EmptyState title="This match hasn't loaded yet">
          The server can&apos;t be reached, and this laptop has no saved copy of the match. It will appear here as soon as the connection is back.
        </EmptyState>
      ) : !view.home || !view.away ? (
        <EmptyState title="The teams aren't known yet" action={<Link href="/console/knockouts" className={buttonClass("primary", "console")}>Go to knockouts</Link>}>
          They are filled in when the table is confirmed and the earlier knockout matches finish.
        </EmptyState>
      ) : live ? (
        <LiveMatch view={view} />
      ) : (
        <BeforeKickoff view={view} />
      )}
    </ConsoleFrame>
  );
}

function BeforeKickoff({ view }: { view: MatchView }) {
  const store = useStore();
  const { connected } = useConnection();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gambleMissing, setGambleMissing] = useState<number[] | null>(null);
  const { match, state } = view;
  const teams = [view.home!, view.away!];

  async function start(acceptMissingGamble: boolean) {
    setBusy(true);
    setError(null);
    const result = await store.act(match.id, () => startMatchAction({ matchId: match.id, expectedVersion: match.version, acceptMissingGamble }));
    setBusy(false);
    if (result.ok) {
      setGambleMissing(null);
      store.mergeMatch(result.data);
    } else if (result.code === "gamble_missing") setGambleMissing(result.teamIds ?? []);
    else {
      setGambleMissing(null);
      setError(result.error);
    }
  }

  const reasons = [
    !connected && "Starting a match needs a connection.",
    state.otherLiveMatchId !== null && `Match ${state.otherLiveMatchId} is still being played. Finish it first.`,
    ...teams.flatMap((t) => missingForTeam(view, t).map((m) => `${t.name}: ${m}`)),
  ].filter((r) => r !== false);
  const late = [...teams, ...(state.otherTeams ?? [])].filter((t) => gambleMissing?.includes(t.id));

  return (
    <>
      <div className="night sticky top-0 z-10 pb-2">
        <MatchBar view={view}>
          <HoldButton onConfirm={() => void start(false)} confirmText="Start the match? The first kickoff of the day locks every gamble." confirmLabel="Start match"
            disabled={reasons.length > 0} loading={busy}>{busy ? "Starting" : "Hold to start match"}</HoldButton>
          <MatchMenu view={view} />
        </MatchBar>
        <div aria-live="polite" data-testid="start-reasons" className="px-4 lg:px-5">
          {error && <p className="text-bad">{error}</p>}
          {reasons.length > 0 && <ul className="flex flex-wrap gap-x-6">{reasons.map((r) => <li key={r}>{r}</li>)}</ul>}
        </div>
      </div>
      {match.stage !== "group" && <HalfLengthPicker match={match} />}
      <div className="grid gap-6 px-4 pt-4 pb-10 lg:grid-cols-2 lg:px-5">
        {teams.map((t) => <LineupEditor key={t.id} view={view} team={t} />)}
      </div>
      <Sheet open={gambleMissing !== null} onClose={() => setGambleMissing(null)} title="No gamble placed">
        <Confirm
          text={`Not placed yet: ${late.map((t) => `${t.captainName} (${t.name})`).join(", ")}. Gambles lock when this match starts, and without one ${late.length > 1 ? "each of these teams loses" : "the team loses"} 1 point. To avoid that, wait while the ${late.length > 1 ? "captains place theirs" : "captain places it"} on their phone.`}
          label="Start anyway" back="Wait" busy={busy} onBack={() => setGambleMissing(null)} onConfirm={() => void start(true)} />
      </Sheet>
    </>
  );
}

function LiveMatch({ view }: { view: MatchView }) {
  const recorder = useRecorder(view);
  useShortcuts((s) => {
    if (s.kind !== "undo") return false;
    recorder.undoLast();
    return true;
  });
  const { match } = view;
  const [showGambles, setShowGambles] = useState(true);
  const hasGambles = match.status === "half_time" && match.stage === "group";
  const log = <EventLog view={view} recorder={recorder} />;

  return (
    <>
      <MatchBar view={view}>
        <Controls view={view} recorder={recorder} />
        <MatchMenu view={view} />
      </MatchBar>
      {match.status === "finished" ? (
        <Finished view={view} recorder={recorder} />
      ) : match.status === "penalties" ? (
        <div className="grid min-h-0 flex-1 gap-6 px-4 pt-3 pb-3 lg:grid-cols-2 lg:px-5">
          <Penalties view={view} recorder={recorder} />
          {log}
        </div>
      ) : (
        // A fresh pad for each phase, so a half-finished entry never carries over.
        <LivePad key={stageOf(match)} view={view} home={view.home!} away={view.away!} recorder={recorder} log={log}
          top={hasGambles && (
            <div role="group" aria-label="Show" className="grid shrink-0 grid-cols-2 gap-2">
              {[true, false].map((gambles) => (
                <Button key={String(gambles)} size="console" variant="quiet" aria-pressed={showGambles === gambles}
                  className={cx(showGambles === gambles && "border-action! bg-action! text-on-action!")} onClick={() => setShowGambles(gambles)}>
                  {gambles ? "Gambles" : "Substitutions and events"}
                </Button>
              ))}
            </div>
          )}
          centre={hasGambles && showGambles ? <HalfTimeGambles view={view} /> : undefined}
          onNeedPad={() => setShowGambles(false)} />
      )}
    </>
  );
}

function Controls({ view, recorder }: { view: MatchView; recorder: Recorder }) {
  const { match, home, away, events } = view;

  const stage = stageOf(match);
  const score = matchScore(match, events);
  const level = score.home === score.away;

  if (stage === "golden_wait") {
    return level ? (
      <HoldButton key="gs" onConfirm={() => void recorder.clock("start_golden")} confirmText={`Start the Golden Period? It lasts ${GOLDEN_PERIOD_S / 60} minutes. If it is still level, penalties follow.`}
        confirmLabel="Start it">Start Golden Period</HoldButton>
    ) : (
      <HoldButton key="gc" onConfirm={() => void recorder.clock("end_golden")} confirmText="The score is no longer level. End the match?">End the match</HoldButton>
    );
  }
  if (stage === "golden") {
    return (
      <HoldButton key="ge" onConfirm={() => void recorder.clock("end_golden")}
        confirmText={level ? "It is still level, so penalties follow. End the Golden Period?" : "End the match?"} confirmLabel={level ? "Go to penalties" : "End the match"}>
        {level ? "End Golden Period" : "Full time"}
      </HoldButton>
    );
  }
  if (stage === "first_half" || stage === "second_half") {
    const half = stage === "first_half" ? 1 : 2;
    const announced = (half === 1 ? match.h1StoppageS : match.h2StoppageS) / 60;
    return (
      <>
        <div role="group" aria-label="Announced stoppage in minutes" className="flex gap-1">
          {[1, 2, 3].map((min) => (
            <Button key={min} size="console" variant="quiet" aria-pressed={announced === min} aria-label={`${min} min stoppage`}
              className={cx("figures min-w-14 px-0 text-lg", announced === min && "bg-ink! text-page!")}
              onClick={() => void recorder.stoppage(half, announced === min ? 0 : min * 60)}>+{min}</Button>
          ))}
        </div>
        {half === 1 ? (
          <HoldButton key="ht" onConfirm={() => void recorder.clock("end_first_half")} confirmText="End the first half?">Half time</HoldButton>
        ) : (
          <HoldButton key="ft" onConfirm={() => void recorder.clock("end_second_half")} confirmText="End the match?">Full time</HoldButton>
        )}
      </>
    );
  }

  if (match.status === "half_time") {
    return (
      <>
        <OpenGamblesButton view={view} />
        <HoldButton onConfirm={() => void recorder.clock("start_second_half")} confirmText="Start the second half?">Start second half</HoldButton>
      </>
    );
  }

  if (match.status === "penalties" && home && away) {
    const s = shootout(match, events, home.id);
    const winner = s.leader === null ? null : s.leader === home.id ? home : away;
    return (
      <HoldButton onConfirm={() => void recorder.clock("finish_shootout")} disabled={!winner}
        confirmText={winner ? `${winner.name} win${s.decided ? "" : ", though the other team could still catch up"}. End the match?` : ""} confirmLabel="End penalties">
        {winner ? `End: ${winner.shortName} win` : "End penalties"}
      </HoldButton>
    );
  }
  return null;
}

function Finished({ view, recorder }: { view: MatchView; recorder: Recorder }) {
  const { match, home, away, events, state } = view;
  const { connected } = useConnection();
  const winnerId = matchOutcome(match, events);
  const winner = winnerId === null ? null : winnerId === home?.id ? home : away;
  return (
    <div className="grid min-h-0 flex-1 gap-6 px-4 pt-4 pb-3 lg:grid-cols-[1fr_2fr] lg:px-5">
      <section className="flex flex-col items-start gap-4">
        <p className="headline text-section" data-testid="outcome">{winner ? `${winner.name} win` : "A draw"}</p>
        {match.walkoverWinnerId !== null && <p>Awarded as a walkover. Events recorded in this match do not count.</p>}
        <p className="text-muted">You can still correct, add or undo events. The table updates by itself. To restart the clock, use More.</p>
        {state.nextMatchId && <Link href={`/console/${state.nextMatchId}`} className={buttonClass("primary", "console")}>Go to the next match</Link>}
        <AwardButton kind="motm" matchId={match.id} about={matchLabel(match)} disabled={!connected} className={buttonClass("quiet", "console")}>
          Choose Man of the Match
        </AwardButton>
        <p className="text-sm text-muted">This can wait. You can also choose on the Awards page.</p>
      </section>
      <EventLog view={view} recorder={recorder} />
    </div>
  );
}
