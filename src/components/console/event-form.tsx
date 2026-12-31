"use client";

import { useState, type FormEvent } from "react";
import { Button, EVENT_LABELS, Field, Input, Select, Sheet, StatusMessage } from "@/components/ui";
import type { EventType, MatchEvent } from "@/lib/types";
import { fieldsOf, isKick, type EventFields } from "./merge";
import type { MatchView } from "./provider";
import type { Recorder } from "./recorder";
import { needsPlayer, PAD_EVENTS } from "./shortcuts";
import { playerText } from "./words";

const KICKS: EventType[] = ["shootout_scored", "shootout_missed"];

/** Corrects an event, or adds one that was missed. Works during the match and after full time. */
export function EventForm({ view, recorder, editing, onClose }: {
  view: MatchView;
  recorder: Recorder;
  editing: MatchEvent | "new" | null;
  onClose: () => void;
}) {
  return (
    <Sheet open={editing !== null} onClose={onClose} title={editing === "new" ? "Add missed event" : "Edit event"}>
      {editing && <Form key={editing === "new" ? "new" : editing.id} view={view} recorder={recorder} event={editing === "new" ? null : editing} onClose={onClose} />}
    </Sheet>
  );
}

/** "7:05" or "7" as milliseconds, or null. */
export function parseTime(text: string): number | null {
  const m = /^\s*(\d{1,3})(?::([0-5]?\d))?\s*$/.exec(text);
  return m ? (Number(m[1]) * 60 + Number(m[2] ?? 0)) * 1000 : null;
}
const timeText = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

function Form({ view, recorder, event, onClose }: { view: MatchView; recorder: Recorder; event: MatchEvent | null; onClose: () => void }) {
  const { match, home, away, state } = view;
  const [at] = useState(() => recorder.stamp());
  const [fields, setFields] = useState<EventFields>(() =>
    event ? fieldsOf(event) : { type: "goal", teamId: home?.id ?? 0, playerId: null, relatedPlayerId: null, half: at.half, clockMs: at.clockMs });
  const [time, setTime] = useState(timeText(fields.clockMs));
  const [error, setError] = useState<string | null>(null);
  const kick = isKick(fields.type);
  const change = (next: Partial<EventFields>) => setFields((f) => ({ ...f, ...next }));

  const squad = state.players.filter((p) => p.teamId === fields.teamId).sort((a, b) => a.jerseyNo - b.jerseyNo);
  // Someone taken off the squad list may still be named on this event.
  const named = [fields.playerId, fields.relatedPlayerId].flatMap((id) => view.player(id) ?? []);
  const options = [...squad, ...named.filter((n) => !squad.some((p) => p.id === n.id))];
  const hasRelated = fields.type === "goal" || fields.type === "penalty_goal" || fields.type === "sub";

  function submit(e: FormEvent) {
    e.preventDefault();
    const typed = parseTime(time);
    if (typed === null) return setError("Write the time as minutes and seconds, such as 7:05.");
    if (needsPlayer(fields.type) && !fields.playerId) return setError("Choose the player.");
    if (fields.type === "sub" && !fields.relatedPlayerId) return setError("Choose who came on.");
    // The same player off and on is one who came back after a red card.
    if (fields.playerId && fields.playerId === fields.relatedPlayerId && fields.type !== "sub") return setError("Choose two different players.");
    // An unchanged time keeps its exact milliseconds, and with them its place in the order.
    const clockMs = time === timeText(fields.clockMs) ? fields.clockMs : typed;
    const clean: EventFields = {
      ...fields, clockMs,
      playerId: fields.type === "corner" ? null : fields.playerId,
      relatedPlayerId: hasRelated ? fields.relatedPlayerId : null,
    };
    if (event) void recorder.edit(event.id, clean);
    else recorder.record(clean, { half: clean.half, clockMs, occurredAt: at.occurredAt });
    onClose();
  }

  const playerSelect = (label: string, value: string | null, set: (id: string | null) => void, none: string) => (
    <Field label={label}>
      {(p) => (
        <Select {...p} value={value ?? ""} onChange={(e) => set(e.target.value || null)}>
          <option value="">{none}</option>
          {options.map((o) => <option key={o.id} value={o.id}>{playerText(o)}</option>)}
        </Select>
      )}
    </Field>
  );

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      {error && <StatusMessage tone="error">{error}</StatusMessage>}
      <Field label="What happened">
        {(p) => (
          <Select {...p} value={fields.type} onChange={(e) => change({ type: e.target.value as EventType, relatedPlayerId: null })}>
            {(kick ? KICKS : PAD_EVENTS.map((x) => x.type)).map((t) => <option key={t} value={t}>{EVENT_LABELS[t]}</option>)}
          </Select>
        )}
      </Field>
      <Field label={fields.type === "own_goal" ? "Team of the player who scored it" : "Team"}>
        {(p) => (
          <Select {...p} value={fields.teamId} onChange={(e) => change({ teamId: Number(e.target.value), playerId: null, relatedPlayerId: null })}>
            {[home, away].map((t) => t && <option key={t.id} value={t.id}>{t.name}</option>)}
          </Select>
        )}
      </Field>
      {fields.type !== "corner" &&
        playerSelect(fields.type === "sub" ? "Going off" : fields.type === "keeper" ? "Now in goal" : "Player", fields.playerId, (playerId) => change({ playerId }), needsPlayer(fields.type) ? "Choose a player" : "Not known")}
      {hasRelated &&
        playerSelect(fields.type === "sub" ? "Coming on" : "Assist", fields.relatedPlayerId, (relatedPlayerId) => change({ relatedPlayerId }), fields.type === "sub" ? "Choose a player" : "No assist")}
      {!kick && (
        <div className="grid grid-cols-2 gap-4">
          <Field label="Half">
            {(p) => (
              <Select {...p} value={fields.half} onChange={(e) => change({ half: Number(e.target.value) as 1 | 2 })}>
                <option value={1}>First half</option>
                {(match.h2StartedAt || fields.half === 2) && <option value={2}>Second half</option>}
              </Select>
            )}
          </Field>
          <Field label="Time into that half">{(p) => <Input {...p} value={time} onChange={(e) => setTime(e.target.value)} autoComplete="off" />}</Field>
        </div>
      )}
      <Button type="submit" size="console">{event ? "Save changes" : "Add event"}</Button>
    </form>
  );
}
