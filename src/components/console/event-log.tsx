"use client";

import { useState } from "react";
import { Button, cx, Icon } from "@/components/ui";
import type { MatchEvent } from "@/lib/types";
import { EventForm } from "./event-form";
import { Kbd } from "./live-pad";
import { eventClock, isKick } from "./merge";
import type { MatchView } from "./provider";
import type { Recorder } from "./recorder";
import { eventText } from "./words";

/** Newest first, undone ones included so they can be brought back. */
export function EventLog({ view, recorder, className }: { view: MatchView; recorder: Recorder; className?: string }) {
  const [editing, setEditing] = useState<MatchEvent | "new" | null>(null);
  const { match, home, away, events, waiting, player } = view;
  // Undone possession changes would only be noise.
  const shown = events.filter((e) => !(e.voided && e.type === "possession")).reverse();
  const teamOf = (e: MatchEvent) => (e.teamId === home?.id ? home : away);

  return (
    <section aria-label="Event log" className={cx("flex min-h-0 flex-1 flex-col", className)}>
      <div className="flex shrink-0 items-center gap-2 pb-2">
        <h2 className="flex-1 headline text-xl">Events</h2>
        <Button size="console" variant="quiet" onClick={() => setEditing("new")}>Add missed event</Button>
        <Button size="console" variant="quiet" onClick={() => recorder.undoLast()}>
          <Icon name="undo" /> Undo last <Kbd>Ctrl+Z</Kbd>
        </Button>
      </div>
      {shown.length === 0 ? (
        <p className="text-muted">No events yet.</p>
      ) : (
        <ol data-testid="event-log" className="min-h-0 flex-1 overflow-y-auto bg-surface">
          {shown.map((e) => (
            <li key={e.id} data-voided={e.voided || undefined} className="flex min-h-14 items-center gap-2 pl-3 not-last:border-b not-last:border-line">
              <span className="figures w-20 shrink-0 leading-5">{isKick(e.type) ? "Penalties" : eventClock(e, match.halfLengthS)}</span>
              <Icon name={e.type} className={e.voided ? "opacity-50" : undefined} />
              <span className="min-w-0 flex-1 py-1 leading-5">
                <span className={cx(e.voided && "text-muted line-through")}>{eventText(e, player)}</span>
                <span className="text-sm text-muted">
                  {" "}{teamOf(e)?.shortName}
                  {e.voided && ", undone"}
                  {waiting.has(e.id) && ", waiting to send"}
                </span>
              </span>
              {e.voided ? (
                <Button size="console" variant="quiet" className="border-transparent text-accent!" onClick={() => recorder.restore(e)}>Restore</Button>
              ) : (
                <>
                  {e.type !== "possession" && (
                    <Button size="console" variant="quiet" className="border-transparent text-accent!" onClick={() => setEditing(e)}>Edit</Button>
                  )}
                  <Button size="console" variant="quiet" className="border-transparent text-accent!" onClick={() => recorder.undo(e)}>Undo</Button>
                </>
              )}
            </li>
          ))}
        </ol>
      )}
      <EventForm view={view} recorder={recorder} editing={editing} onClose={() => setEditing(null)} />
    </section>
  );
}
