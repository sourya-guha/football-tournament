"use client";

import { useState, type FormEvent } from "react";
import { Button, cx, Field, Icon, Input, TeamName } from "@/components/ui";
import type { Team } from "@/lib/types";
import { useConnection, useStore, type MatchView } from "./provider";

/** Teams that lose a point if the second half starts now. Null when this laptop cannot know. */
export function unopenedTeams(view: MatchView): Team[] | null {
  const ids = view.state.unopenedTeamIds;
  if (view.match.stage !== "group") return [];
  return ids && [view.home, view.away].filter((t) => t !== null && ids.includes(t.id)) as Team[];
}

/** Each captain's gamble at half time. The code lives only in the field, and is cleared once it has worked. */
export function HalfTimeGambles({ view }: { view: MatchView }) {
  const { connected } = useConnection();
  const unopened = unopenedTeams(view);
  return (
    <section aria-label="Gambles" className="flex flex-col gap-2">
      <h2 className="font-semibold">Gambles, open now until the second half starts</h2>
      {(!connected || unopened === null) && (
        <p className="bg-cloth-raised px-3 py-2">
          Gambles can only be opened with a connection. If the internet is down, hold the second half, or start it and undo the start later, so no captain loses a point for it.
        </p>
      )}
      {[view.home, view.away].map((team) => {
        if (!team) return null;
        const opened = view.state.openedGambles.find((g) => g.teamId === team.id);
        return (
          <div key={team.id} data-testid={`gamble-${team.id}`} className="bg-cloth px-3 py-3">
            <div className="flex flex-wrap items-center justify-between gap-x-4">
              <TeamName team={team} className="font-semibold" />
              {opened ? (
                <p className="flex items-center gap-2"><Icon name="check" className="text-win" /> Opened: {opened.pick === "win" ? "a win" : "a loss"}</p>
              ) : unopened === null ? (
                <p className="text-dust">Waiting for the connection</p>
              ) : (
                <p className={cx(!unopened.includes(team) && "text-dust")}>{unopened.includes(team) ? "Not opened" : "None on this match"}</p>
              )}
            </div>
            {!opened && unopened?.includes(team) && <CodeForm matchId={view.match.id} team={team} />}
          </div>
        );
      })}
    </section>
  );
}

function CodeForm({ matchId, team }: { matchId: number; team: Team }) {
  const store = useStore();
  const { connected } = useConnection();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const result = await store.openGamble(matchId, team.id, code);
    setBusy(false);
    setError(result.ok ? null : result.error);
    if (!result.ok) return;
    setCode("");
    store.mergeGamble(result.data);
  }

  return (
    <form onSubmit={submit} className="mt-2 flex items-start gap-2" autoComplete="off">
      <Field label={`Code from ${team.captainName}`} error={error} className="flex-1">
        {(p) => (
          // No name, so no browser or tool that collects form fields can pick the code up by accident.
          <Input {...p} value={code} onChange={(e) => setCode(e.target.value)} required maxLength={40} placeholder="K7QM-3XRA"
            autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false} data-sentry-mask="" className="min-h-tap-console uppercase" />
        )}
      </Field>
      <Button type="submit" size="console" loading={busy} disabled={!connected} className="mt-7">{busy ? "Opening" : "Open gamble"}</Button>
    </form>
  );
}
