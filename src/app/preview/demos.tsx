"use client";

import { useState } from "react";
import { Button, Field, HoldButton, Input, Select, Sheet, useToast } from "@/components/ui";

export function ButtonDemos() {
  const [started, setStarted] = useState(0);
  const toast = useToast();
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => toast("Player added", "success")}>Add player</Button>
        <Button variant="quiet" onClick={() => toast("Lunch has moved to 1:40")}>Move lunch</Button>
        <Button variant="danger" onClick={() => toast("Can't remove a player who has started a match.", "error")}>Remove player</Button>
        <Button loading>Saving</Button>
        <Button disabled>Add player</Button>
      </div>
      <div className="flex flex-wrap items-start gap-3">
        <HoldButton confirmText="Start the match? This locks both gambles." confirmLabel="Start match" onConfirm={() => setStarted((v) => v + 1)}>
          Hold to start match
        </HoldButton>
        <HoldButton variant="danger" confirmText="End the match now?" confirmLabel="Full time" onConfirm={() => setStarted((v) => v + 1)}>
          Hold for full time
        </HoldButton>
        <HoldButton disabled confirmText="Start the second half?" onConfirm={() => {}}>
          Hold for second half
        </HoldButton>
      </div>
      <p className="text-muted">Confirmed {started} times</p>
    </div>
  );
}

export function FormDemos() {
  const [open, setOpen] = useState(false);
  const fields = (
    <div className="grid gap-4 md:grid-cols-2">
      <Field label="Player name">{(p) => <Input {...p} placeholder="Arjun Sen" />}</Field>
      <Field label="Jersey number" hint="1 to 99, one per team" error="Number 7 is taken by Rick.">
        {(p) => <Input {...p} inputMode="numeric" defaultValue="7" />}
      </Field>
      <Field label="Position">
        {(p) => (
          <Select {...p} defaultValue="MID">
            <option value="GK">Goalkeeper</option>
            <option value="DEF">Defender</option>
            <option value="MID">Midfielder</option>
            <option value="FWD">Forward</option>
          </Select>
        )}
      </Field>
      <Field label="Batch year">{(p) => <Input {...p} disabled defaultValue="2022" />}</Field>
    </div>
  );
  return (
    <div className="flex flex-col items-start gap-6">
      <div className="w-full">{fields}</div>
      <Button variant="quiet" onClick={() => setOpen(true)}>Open sheet</Button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="Add player"
        footer={
          <>
            <Button onClick={() => setOpen(false)}>Add player</Button>
            <Button variant="quiet" onClick={() => setOpen(false)}>Cancel</Button>
          </>
        }
      >
        {fields}
      </Sheet>
    </div>
  );
}
