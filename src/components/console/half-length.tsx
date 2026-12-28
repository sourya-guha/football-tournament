"use client";

import { useState } from "react";
import { halfLengthAction } from "@/app/console/actions";
import { Button, cx, StatusMessage } from "@/components/ui";
import { halfLengths } from "@/lib/tournament";
import type { Match } from "@/lib/types";
import { useConnection, useStore } from "./provider";

/** The playing rules leave the length of a knockout's halves to the time left in the day. */
export function HalfLengthPicker({ match }: { match: Match }) {
  const store = useStore();
  const { connected } = useConnection();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function choose(minutes: number) {
    setBusy(true);
    const result = await store.act(match.id, () => halfLengthAction({ matchId: match.id, seconds: minutes * 60 }));
    setBusy(false);
    setError(result.ok ? null : result.error);
    if (result.ok) store.mergeMatch(result.data);
  }

  return (
    <section aria-labelledby="half-length" className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 pt-4 lg:px-5">
      <h2 id="half-length" className="font-semibold">Minutes in each half</h2>
      <div role="group" aria-labelledby="half-length" className="flex gap-2">
        {halfLengths(match.stage).map((min) => {
          const chosen = match.halfLengthS === min * 60;
          return (
            <Button key={min} size="console" variant="quiet" aria-pressed={chosen} disabled={busy || !connected}
              className={cx("figures min-w-16 text-xl", chosen && "border-action! bg-action! text-on-action!")} onClick={() => void choose(min)}>{min}</Button>
          );
        })}
      </div>
      <p className="text-sm text-muted">It can&apos;t be changed after kickoff.</p>
      {error && <StatusMessage tone="error">{error}</StatusMessage>}
    </section>
  );
}
