"use client";

import { useState } from "react";
import { Button, cx, Icon, TeamName } from "@/components/ui";
import type { MatchEvent, Team } from "@/lib/types";
import { KICKS_EACH, shootout } from "./merge";
import type { MatchView } from "./provider";
import type { Recorder } from "./recorder";
import { playerText } from "./words";

export function Penalties({ view, recorder }: { view: MatchView; recorder: Recorder }) {
  const [first, setFirst] = useState<number | null>(null);
  const [kicker, setKicker] = useState<string | null>(null);
  // A double click must not become two kicks by the same team.
  const [paused, setPaused] = useState(false);
  const { match, home, away, events, player } = view;
  if (!home || !away) return null;

  const s = shootout(match, events, first ?? home.id);
  const next = s.next === home.id ? home : away;
  const taken = new Set((next === home ? s.home : s.away).map((e) => e.playerId));
  const squad = [...view.pitch(next.id), ...view.bench(next.id)];
  const chosen = squad.find((p) => p.id === kicker) ?? null;
  const started = s.home.length + s.away.length > 0;
  const leader = s.leader === home.id ? home : s.leader === away.id ? away : null;

  function kick(scored: boolean) {
    if (paused) return;
    setPaused(true);
    setTimeout(() => setPaused(false), 500);
    recorder.record({ type: scored ? "shootout_scored" : "shootout_missed", teamId: next.id, playerId: chosen?.id ?? null, relatedPlayerId: null }, recorder.stamp());
    setKicker(null);
  }

  const row = (team: Team, kicks: MatchEvent[]) => (
    <tr className="border-b border-line last:border-0">
      <th scope="row" className="py-2 pr-4 pl-3 text-left font-semibold"><TeamName team={team} /></th>
      {Array.from({ length: Math.max(KICKS_EACH, s.home.length, s.away.length) }, (_, i) => {
        const e = kicks[i];
        const scored = e?.type === "shootout_scored";
        return (
          <td key={i} className="w-9 px-0.5 py-2 text-center sm:w-12 sm:px-1">
            {e ? <Icon name={e.type} size={28} title={`${scored ? "Scored" : "Missed"}${e.playerId ? ` by ${playerText(player(e.playerId))}` : ""}`} className={cx("mx-auto", scored ? "text-good" : "text-bad")} />
              : <span className="text-muted" aria-label="Not taken">·</span>}
          </td>
        );
      })}
      <td className="figures px-3 text-right text-2xl text-ink">{team === home ? s.homeScore : s.awayScore}</td>
    </tr>
  );

  return (
    <section aria-label="Penalties" className="flex min-h-0 flex-col gap-3">
      <table className="w-full bg-surface">
        <caption className="sr-only">Penalties so far</caption>
        <tbody>{row(home, s.home)}{row(away, s.away)}</tbody>
      </table>

      {!started && (
        <div role="group" aria-label="Who kicks first" className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">Who kicks first?</span>
          {[home, away].map((t) => (
            <Button key={t.id} size="console" variant="quiet" aria-pressed={next === t} className={cx(next === t && "border-action! bg-action! text-on-action!")}
              onClick={() => { setFirst(t.id); setKicker(null); }}>{t.name}</Button>
          ))}
        </div>
      )}

      <p aria-live="polite" data-testid="next-kick" className="text-lg font-semibold">
        {s.decided && leader ? `${leader.name} have won. End the penalties above.` : `Next: ${next.name}`}
      </p>
      <div className="flex gap-2">
        <Button size="console" className="flex-1 text-lg" onClick={() => kick(true)}><Icon name="shootout_scored" size={24} /> Scored</Button>
        <Button size="console" variant="danger" className="flex-1 text-lg" onClick={() => kick(false)}><Icon name="shootout_missed" size={24} /> Missed</Button>
      </div>
      <h2 className="text-sm text-muted">Kicker for {next.name}, if you know it</h2>
      <div role="group" aria-label="Kicker" className="grid min-h-0 auto-rows-max grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3">
        {squad.map((p) => (
          <button key={p.id} type="button" aria-pressed={chosen?.id === p.id} onClick={() => setKicker(chosen?.id === p.id ? null : p.id)}
            className={cx("press flex min-h-tap-console items-center gap-2 rounded-control border px-2 text-left", chosen?.id === p.id ? "border-action bg-action text-on-action" : "border-line bg-surface hover:border-action")}>
            <span className="figures w-6 shrink-0 text-right text-lg">{p.jerseyNo}</span>
            <span className="line-clamp-2 min-w-0 flex-1 leading-5">{p.name}</span>
            {taken.has(p.id) && <span className="text-sm">Taken</span>}
          </button>
        ))}
      </div>
    </section>
  );
}
