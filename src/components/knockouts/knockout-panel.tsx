"use client";

import { useState, useTransition } from "react";
import { confirmTopFourAction, settleTieAction } from "@/app/console/knockouts/actions";
import { Button, StatusMessage, TeamName, useToast } from "@/components/ui";
import type { KnockoutState } from "@/lib/server/knockouts";
import type { Team } from "@/lib/types";

type State = Pick<KnockoutState, "groupMatchesLeft" | "ties" | "topFour" | "bracket">;

export function KnockoutPanel({ state, teams }: { state: State; teams: Team[] }) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const teamOf = (id: number) => teams.find((t) => t.id === id) ?? null;

  const confirm = () =>
    start(async () => {
      const result = await confirmTopFourAction();
      toast(result.ok ? "Knockout teams confirmed" : result.error, result.ok ? "success" : "error");
    });

  if (state.bracket === "started") return <StatusMessage>The knockouts have started, so the teams are fixed.</StatusMessage>;
  if (state.groupMatchesLeft > 0) {
    return (
      <StatusMessage>
        {state.groupMatchesLeft === 1 ? "1 group match is" : `${state.groupMatchesLeft} group matches are`} still to finish. The top four can be confirmed after that.
      </StatusMessage>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      {state.ties.map((tie) => <TossForm key={tie.join()} teams={tie.map(teamOf).filter((t) => t !== null)} />)}
      {state.topFour && (
        <>
          {state.bracket === "outdated" && <StatusMessage tone="error">A correction changed the top four. Confirm them again.</StatusMessage>}
          {state.bracket === "confirmed" && <StatusMessage tone="success">Confirmed. Qualifier 1 and the Eliminator are ready to play.</StatusMessage>}
          <dl className="grid gap-4 sm:grid-cols-2">
            {([["Qualifier 1", 0], ["Eliminator", 2]] as const).map(([label, i]) => (
              <div key={label} className="rounded-card bg-surface px-4 py-3">
                <dt className="mb-2 headline text-xl">{label}</dt>
                {state.topFour!.slice(i, i + 2).map((id) => <dd key={id} className="py-1 font-semibold"><TeamName team={teamOf(id)} /></dd>)}
              </div>
            ))}
          </dl>
          {state.bracket !== "confirmed" && (
            <Button size="console" className="self-start" loading={pending} onClick={confirm}>{pending ? "Confirming" : "Confirm these four teams"}</Button>
          )}
        </>
      )}
    </div>
  );
}

function TossForm({ teams }: { teams: Team[] }) {
  const toast = useToast();
  const [pending, start] = useTransition();
  const [order, setOrder] = useState<number[]>([]);
  const names = teams.map((t) => t.name).join(teams.length > 2 ? ", " : " and ");
  const left = teams.filter((t) => !order.includes(t.id));

  function choose(id: number) {
    const next = [...order, id];
    const rest = teams.filter((t) => !next.includes(t.id));
    setOrder(rest.length === 1 ? [...next, rest[0]!.id] : next);
  }
  const save = () =>
    start(async () => {
      const result = await settleTieAction(order);
      if (!result.ok) setOrder([]);
      toast(result.ok ? "Coin toss recorded" : result.error, result.ok ? "success" : "error");
    });

  return (
    <section className="rounded-card bg-surface px-4 py-4 md:px-6" aria-label={`Coin toss: ${names}`}>
      <h3 className="mb-1 headline text-xl">Coin toss needed</h3>
      <p className="mb-4 max-w-prose text-muted">
        {names} are level on everything. Toss the coin with {teams.length === 2 ? "both" : "all"} captains present, then press the
        {teams.length === 2 ? " winner." : " teams in the order they won, best first."}
      </p>
      {order.length > 0 && (
        <ol className="mb-4">{order.map((id, i) => <li key={id} className="flex items-center gap-3 py-1"><span className="figures w-5">{i + 1}</span><TeamName team={teams.find((t) => t.id === id)!} /></li>)}</ol>
      )}
      <div className="flex flex-wrap gap-3">
        {order.length < teams.length && left.map((t) => <Button key={t.id} variant="quiet" size="console" onClick={() => choose(t.id)}>{t.name}</Button>)}
        {order.length === teams.length && (
          <>
            <Button size="console" loading={pending} onClick={save}>{pending ? "Saving" : "Record this result"}</Button>
            <Button size="console" variant="quiet" onClick={() => setOrder([])}>Start again</Button>
          </>
        )}
      </div>
    </section>
  );
}
