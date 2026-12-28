"use client";

import { useState } from "react";
import { openGamblesAction } from "@/app/console/actions";
import { HoldButton, Icon, TeamName, useToast } from "@/components/ui";
import { useConnection, useStore, type MatchView } from "./provider";

/** Teams whose gamble on this match is still sealed. Null until the server has half time, and on a copy saved before that. */
const sealedOn = (view: MatchView) => view.state.sealedTeamIds ?? null;

/** Beside "Start second half". Not there when there is nothing to open. */
export function OpenGamblesButton({ view }: { view: MatchView }) {
  const store = useStore();
  const toast = useToast();
  const { connected } = useConnection();
  const [busy, setBusy] = useState(false);
  if (!sealedOn(view)?.length) return null;

  async function open() {
    setBusy(true);
    const result = await store.act(view.match.id, () => openGamblesAction({ matchId: view.match.id }));
    if (result.ok) await store.refresh(view.match.id);
    else toast(result.error, "error");
    setBusy(false);
  }
  return (
    <HoldButton onConfirm={() => void open()} confirmText="Open the gambles on this match? Only admins will see them, so announce them on the ground." confirmLabel="Open gambles" disabled={!connected} loading={busy}>
      {busy ? "Opening" : "Open gambles"}
    </HoldButton>
  );
}

/** Each team's gamble on this match, at half time. */
export function HalfTimeGambles({ view }: { view: MatchView }) {
  const sealed = sealedOn(view);
  return (
    <section aria-label="Gambles" className="flex flex-col gap-2">
      <h2 className="headline text-xl">Gambles</h2>
      {sealed === null && <p className="border-l-4 border-accent bg-surface px-3 py-2">This laptop hasn&apos;t heard from the server since half time, so it can&apos;t open gambles yet.</p>}
      {[view.home, view.away].map((team) => {
        const opened = view.state.openedGambles.find((g) => g.teamId === team?.id);
        return team && (
          <div key={team.id} data-testid={`gamble-${team.id}`} className="flex flex-wrap items-center justify-between gap-x-4 bg-surface px-3 py-3">
            <TeamName team={team} className="font-semibold" />
            {opened ? (
              <p className="flex items-center gap-2"><Icon name="check" className="text-good" /> Opened: {opened.pick === "win" ? "a win" : "a loss"}</p>
            ) : sealed?.includes(team.id) ? <p className="font-semibold text-accent">Not opened yet</p>
            : <p className="text-muted">{sealed ? "No gamble on this match" : "Not known yet"}</p>}
          </div>
        );
      })}
      {view.state.openedGambles.length > 0 && <p className="border-l-4 border-accent bg-surface px-3 py-2">Only admins see this. Announce it on the ground. Everyone else sees it at full time.</p>}
      {sealed !== null && sealed.length === 0 ? null : <p className="text-sm text-muted">Any gamble you don&apos;t open now opens by itself once the second half starts.</p>}
    </section>
  );
}
