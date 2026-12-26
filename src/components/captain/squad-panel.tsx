"use client";

import { useRef, useState, type FormEvent } from "react";
import { removePhotoAction, removePlayerAction, savePlayerAction, uploadPhotoAction } from "@/app/captain/actions";
import { Button, EmptyState, Field, Icon, Input, PlayerAvatar, Select, Sheet, StatusMessage, useToast } from "@/components/ui";
import type { Player, Position } from "@/lib/types";
import { resizePhoto } from "./resize-photo";

const POSITIONS: Record<Position, string> = { GK: "Goalkeeper", DEF: "Defender", MID: "Midfielder", FWD: "Forward" };
const CONNECTION = "That didn't save. Check your connection and try again.";

export function SquadPanel({ teamId, players, onChange, locked }: {
  teamId: number;
  players: Player[];
  onChange: (players: Player[]) => void;
  /** Squads close at the first kickoff of the day. */
  locked: boolean;
}) {
  const [editing, setEditing] = useState<Player | "new" | null>(null);
  const keepers = players.filter((p) => p.position === "GK").length;
  const missing = [
    players.length < 6 && `${6 - players.length} more ${players.length === 5 ? "player" : "players"} to field a team`,
    players.length > 0 && keepers === 0 && "a goalkeeper",
  ].filter(Boolean);

  const upsert = (p: Player) =>
    onChange([...players.filter((x) => x.id !== p.id), p].sort((a, b) => a.jerseyNo - b.jerseyNo));

  return (
    <section aria-labelledby="squad-title">
      <div className="mb-3 flex items-center justify-between gap-4">
        <h2 id="squad-title" className="font-display text-xl font-semibold">
          Squad{players.length > 0 && <span className="text-dust"> ({players.length})</span>}
        </h2>
        {!locked && players.length > 0 && <Button variant="quiet" onClick={() => setEditing("new")}><Icon name="plus" />Add player</Button>}
      </div>
      {locked && <p className="mb-3 text-dust">Squads locked when the first match kicked off. Ask an organizer to make changes.</p>}
      {!locked && missing.length > 0 && players.length > 0 && <p className="mb-3">You need {missing.join(" and ")}.</p>}
      {players.length === 0 ? (
        <EmptyState title="No players yet" action={!locked && <Button onClick={() => setEditing("new")}>Add your first player</Button>}>
          {locked ? null : "Add everyone who might play, including substitutes."}
        </EmptyState>
      ) : (
        <ul>
          {players.map((p) => {
            const details = (
              <>
                <PlayerAvatar player={p} />
                <span className="figures w-8 text-right text-lg">{p.jerseyNo}</span>
                <span className="min-w-0 flex-1 text-left">
                  <span className="block truncate font-semibold">{p.name}</span>
                  <span className="block text-sm text-dust">{POSITIONS[p.position]}{p.batchYear && `, batch of ${p.batchYear}`}</span>
                </span>
              </>
            );
            return (
              <li key={p.id} className="border-t border-dust/20">
                {locked ? (
                  <div className="flex items-center gap-3 py-2">{details}</div>
                ) : (
                  <button type="button" onClick={() => setEditing(p)} className="flex w-full items-center gap-3 py-2 hover:bg-cloth">
                    {details}
                    <span className="pr-2 text-sm text-dust">Edit</span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {editing && (
        <PlayerSheet
          key={editing === "new" ? "new" : editing.id}
          teamId={teamId}
          player={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={upsert}
          onRemoved={(id) => onChange(players.filter((p) => p.id !== id))}
        />
      )}
    </section>
  );
}

function PlayerSheet({ teamId, player, onClose, onSaved, onRemoved }: {
  teamId: number;
  player: Player | null;
  onClose: () => void;
  onSaved: (p: Player) => void;
  onRemoved: (id: string) => void;
}) {
  const toast = useToast();
  const fileInput = useRef<HTMLInputElement>(null);
  const [current, setCurrent] = useState(player);
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [busy, setBusy] = useState<"save" | "remove" | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState({ name: player?.name ?? "", jerseyNo: player ? String(player.jerseyNo) : "" });

  async function choose(file: File | undefined) {
    if (!file) return;
    setError(null);
    try {
      const blob = await resizePhoto(file);
      if (photo) URL.revokeObjectURL(photo.url);
      setPhoto({ blob, url: URL.createObjectURL(blob) });
    } catch {
      setError("We couldn't open that photo. Try a different one, or take a screenshot of it.");
    }
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = new FormData(e.currentTarget);
    const year = String(form.get("batchYear") ?? "");
    setBusy("save");
    setError(null);
    try {
      const saved = await savePlayerAction({
        id: current?.id,
        teamId,
        name: draft.name,
        jerseyNo: Number(draft.jerseyNo),
        position: form.get("position") as Position,
        batchYear: year ? Number(year) : null,
      });
      if (!saved.ok) return setError(saved.error);
      // Kept, so if the photo fails, trying again updates this player instead of adding a second one.
      setCurrent(saved.data);
      onSaved(saved.data);
      if (photo) {
        const upload = new FormData();
        upload.set("playerId", saved.data.id);
        upload.set("file", photo.blob, "photo.jpg");
        const done = await uploadPhotoAction(upload);
        if (!done.ok) return setError(`${saved.data.name} is saved, but the photo isn't. ${done.error}`);
        onSaved(done.data);
      }
      toast(`${saved.data.name} saved`, "success");
      onClose();
    } catch {
      setError(CONNECTION);
    } finally {
      setBusy(null);
    }
  }

  async function remove(kind: "player" | "photo") {
    if (!current) return;
    if (photo && kind === "photo") return setPhoto(null);
    setBusy("remove");
    setError(null);
    try {
      if (kind === "photo") {
        const done = await removePhotoAction({ playerId: current.id });
        if (!done.ok) return setError(done.error);
        setCurrent(done.data);
        onSaved(done.data);
      } else {
        const done = await removePlayerAction({ playerId: current.id });
        if (!done.ok) return setError(done.error);
        toast(`${current.name} removed`, "success");
        onRemoved(current.id);
        onClose();
      }
    } catch {
      setError(CONNECTION);
    } finally {
      setBusy(null);
    }
  }

  const photoUrl = photo?.url ?? current?.photoUrl ?? null;
  return (
    <Sheet open onClose={onClose} title={player ? "Edit player" : "Add player"}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        {error && <StatusMessage tone="error">{error}</StatusMessage>}
        <div className="flex items-end gap-4">
          <PlayerAvatar size={88} player={{ name: draft.name, jerseyNo: Number(draft.jerseyNo) || 0, photoUrl }} />
          <div className="flex flex-col items-start gap-1">
            <input ref={fileInput} type="file" accept="image/*" className="sr-only" aria-label="Photo" tabIndex={-1} onChange={(e) => choose(e.target.files?.[0])} />
            <Button variant="quiet" onClick={() => fileInput.current?.click()}>{photoUrl ? "Change photo" : "Add photo"}</Button>
            {photoUrl && <button type="button" className="min-h-tap text-dust underline underline-offset-4" onClick={() => remove("photo")}>Remove photo</button>}
          </div>
        </div>
        <p className="text-sm text-dust">Photos are public on this site. Ask the player first.</p>
        <Field label="Name">
          {(p) => <Input {...p} name="name" required maxLength={60} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />}
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Jersey number">
            {(p) => <Input {...p} name="jerseyNo" type="number" inputMode="numeric" min={0} max={99} required value={draft.jerseyNo} onChange={(e) => setDraft({ ...draft, jerseyNo: e.target.value })} />}
          </Field>
          <Field label="Batch year (optional)">
            {(p) => <Input {...p} name="batchYear" type="number" inputMode="numeric" min={1950} max={2030} defaultValue={player?.batchYear ?? ""} />}
          </Field>
        </div>
        <Field label="Position">
          {(p) => (
            <Select {...p} name="position" defaultValue={player?.position ?? "MID"}>
              {Object.entries(POSITIONS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </Select>
          )}
        </Field>
        <Button type="submit" loading={busy === "save"}>{busy === "save" ? "Saving" : "Save player"}</Button>
        {current && (confirming ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="flex-1">Remove {current.name} from the squad?</p>
            <Button variant="danger" loading={busy === "remove"} onClick={() => remove("player")}>Remove</Button>
            <Button variant="quiet" onClick={() => setConfirming(false)}>Keep</Button>
          </div>
        ) : (
          <button type="button" className="min-h-tap self-start text-dust underline underline-offset-4 hover:text-ivory" onClick={() => setConfirming(true)}>
            Remove from squad
          </button>
        ))}
      </form>
    </Sheet>
  );
}
