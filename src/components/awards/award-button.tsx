"use client";

import { useRef, useState, type ReactNode } from "react";
import { awardChoiceAction, saveAwardAction, withdrawAwardAction } from "@/app/(public)/awards/actions";
import type { ServerResult } from "@/lib/server/errors";
import type { AwardKind } from "@/lib/types";
import { Button, Field, Input, Sheet, StatusMessage, useToast } from "../ui";
import { awardInfo } from "./kinds";
import type { AwardChoice, Candidate } from "./types";

type Answer<T> = { ok: true; data: T } | { ok: false; error: string; code?: string };

async function ask<T>(work: () => Promise<ServerResult<T>>): Promise<Answer<T>> {
  try {
    return await work();
  } catch {
    return { ok: false, error: "Can't reach the server. Check the connection and try again." };
  }
}

const SEARCH_FROM = 20;

/** Opens the list of everyone who may get an award. Admins only; the server checks again. */
export function AwardButton({ kind, matchId = null, about, className, disabled, onSaved, children }: {
  kind: AwardKind;
  /** Man of the Match only. */
  matchId?: number | null;
  /** Which match, for the title. */
  about?: string;
  className: string;
  disabled?: boolean;
  onSaved?: () => void;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<AwardChoice | null>(null);
  const [winnerId, setWinnerId] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  /** Answers to an earlier opening are ignored. */
  const opening = useRef(0);
  const toast = useToast();
  const { name, noteHint } = awardInfo(kind);
  const title = about ? `${name}, ${about}` : name;

  async function load() {
    const mine = ++opening.current;
    setChoice(null);
    setSure(false);
    const result = await ask(() => awardChoiceAction({ kind, matchId }));
    if (mine !== opening.current) return;
    if (!result.ok) return setError(result.error);
    setChoice(result.data);
    setWinnerId(result.data.award?.winnerId ?? null);
    setNote(result.data.award?.note ?? "");
  }
  function show() {
    setOpen(true);
    setError(null);
    setSearch("");
    void load();
  }
  function close() {
    opening.current++;
    setOpen(false);
    setChoice(null);
  }

  async function change(work: () => Promise<ServerResult>, done: string) {
    const mine = opening.current;
    setBusy(true);
    setError(null);
    const result = await ask(work);
    setBusy(false);
    if (result.ok) {
      toast(done, "success");
      if (mine === opening.current) close();
      onSaved?.();
      return;
    }
    if (mine !== opening.current) return toast(result.error, "error");
    setError(result.error);
    if (result.code === "award_changed") {
      onSaved?.();
      await load();
    }
  }

  const award = choice?.award ?? null;
  const winner = choice?.candidates.find((c) => c.id === winnerId) ?? null;
  const save = (announce: boolean) => winner && change(
    () => saveAwardAction({ kind, matchId, winnerId: winner.id, note, announce, seen: award?.seen ?? null }),
    award?.announced ? `Corrected. ${title}: ${winner.name}.` : announce ? `Announced. ${title}: ${winner.name}.` : `Saved. Only admins can see it until it is announced.`,
  );
  const wanted = search.trim().toLowerCase();
  const shown = (choice?.candidates ?? []).filter((c) => c.id === winnerId || `${c.name} ${c.detail}`.toLowerCase().includes(wanted));

  return (
    <>
      <button type="button" className={className} disabled={disabled} onClick={show}>{children}</button>
      <Sheet open={open} onClose={close} title={title} footer={choice && (
        <>
          <Button loading={busy} disabled={!winner} onClick={() => void save(true)}>
            {award?.announced ? "Save correction" : winner ? `Announce ${winner.name}` : "Announce"}
          </Button>
          {award?.announced ? (
            <Button variant={sure ? "danger" : "quiet"} disabled={busy} onBlur={() => setSure(false)}
              onClick={() => (sure ? void change(() => withdrawAwardAction({ id: award.id, seen: award.seen }), `Withdrawn. ${title} is "To be announced" again.`) : setSure(true))}>
              {sure ? "Withdraw for everyone" : "Withdraw"}
            </Button>
          ) : (
            <Button variant="quiet" disabled={!winner || busy} onClick={() => void save(false)}>Save, announce later</Button>
          )}
        </>
      )}>
        <div className="flex flex-col gap-4">
          {error && <StatusMessage tone="error">{error}</StatusMessage>}
          {!choice ? !error && <p role="status">Loading</p> : (
            <>
              <p>{award?.announced ? "Announced. Everyone can see it." : award ? "Chosen, but not announced. Only admins can see it." : "Nobody chosen yet."}</p>
              {choice.candidates.length > SEARCH_FROM && (
                <Field label="Find a player">{(p) => <Input {...p} type="search" value={search} onChange={(e) => setSearch(e.target.value)} />}</Field>
              )}
              <fieldset>
                <legend className="mb-2 font-semibold">{kind === "motm" ? "Players in this match, with their figures from it" : "Winner"}</legend>
                <div className="flex flex-col">
                  {shown.map((c) => (
                    <label key={c.id} className="flex min-h-tap-console items-center gap-3 border-b border-current/25 px-2 py-1 has-checked:outline-2 has-checked:-outline-offset-2">
                      <input type="radio" name={`${kind}-${matchId}`} className="size-5 shrink-0" checked={c.id === winnerId} onChange={() => setWinnerId(c.id)} />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{c.name}</span>
                        <span className="block text-sm">{c.detail}</span>
                      </span>
                      {c.stats && <span className="max-w-[45%] text-right text-sm">{figures(c.stats)}</span>}
                    </label>
                  ))}
                  {shown.length === 0 && <p>{choice.candidates.length === 0 ? "No players in the squads yet." : "No player matches that."}</p>}
                </div>
              </fieldset>
              {kind !== "motm" && (
                <Field label="Line under the name (optional)" hint={`For example: ${noteHint}`}>
                  {(p) => <Input {...p} value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} />}
                </Field>
              )}
            </>
          )}
        </div>
      </Sheet>
    </>
  );
}

/** "2 goals, 1 assist, let in 3". */
function figures({ goals, assists, saves, letIn }: NonNullable<Candidate["stats"]>): string {
  const count = (n: number, word: string) => n > 0 && `${n} ${word}${n === 1 ? "" : "s"}`;
  return [count(goals, "goal"), count(assists, "assist"), count(saves, "save"), letIn !== null && `let in ${letIn}`].filter(Boolean).join(", ") || "None";
}
