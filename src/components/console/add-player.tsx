"use client";

import { useState, type FormEvent } from "react";
import { addPlayerAction } from "@/app/console/actions";
import { Button, Field, Input, Select, Sheet, StatusMessage, useToast } from "@/components/ui";
import type { Player, Position, Team } from "@/lib/types";
import { useConnection, useStore } from "./provider";

/** For someone who turns up on the day. The rest of their profile can wait. */
export function AddPlayer({ matchId, team, onAdded }: { matchId: number; team: Team; onAdded?: (player: Player) => void }) {
  const store = useStore();
  const toast = useToast();
  const { connected } = useConnection();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const name = String(data.get("name")).trim();
    const jerseyNo = Number(data.get("jerseyNo"));
    setBusy(true);
    const result = await store.act(matchId, () =>
      addPlayerAction({ teamId: team.id, name, jerseyNo, position: String(data.get("position")) as Position }));
    setBusy(false);
    if (!result.ok) return setError(result.error);
    store.mergePlayer(matchId, result.data);
    onAdded?.(result.data);
    toast(`#${jerseyNo} ${name} added to ${team.name}`, "success");
    setError(null);
    setOpen(false);
  }

  return (
    <>
      <Button size="console" variant="quiet" className="text-ivory" onClick={() => setOpen(true)}>Add player</Button>
      <Sheet open={open} onClose={() => setOpen(false)} title={`Add a player to ${team.name}`}>
        {open && (
          <form onSubmit={submit} className="flex flex-col gap-4">
            {!connected && <StatusMessage>Adding a player needs a connection.</StatusMessage>}
            {error && <StatusMessage tone="error">{error}</StatusMessage>}
            <Field label="Name">{(p) => <Input {...p} name="name" required maxLength={60} autoFocus autoComplete="off" />}</Field>
            <Field label="Jersey number">{(p) => <Input {...p} name="jerseyNo" type="number" required min={0} max={99} inputMode="numeric" />}</Field>
            <Field label="Position">
              {(p) => (
                <Select {...p} name="position" defaultValue="MID">
                  <option value="GK">Goalkeeper</option>
                  <option value="DEF">Defender</option>
                  <option value="MID">Midfielder</option>
                  <option value="FWD">Forward</option>
                </Select>
              )}
            </Field>
            <Button type="submit" size="console" loading={busy} disabled={!connected}>{busy ? "Adding" : "Add player"}</Button>
          </form>
        )}
      </Sheet>
    </>
  );
}
