"use client";

import { useRef, useState, type ReactNode } from "react";
import { awardChoiceAction, saveAwardAction, withdrawAwardAction } from "@/app/(public)/awards/actions";
import type { ServerResult } from "@/lib/server/errors";
import { savePct, type AwardFigures } from "@/lib/tournament";
import type { AwardKind } from "@/lib/types";
import { Button, Field, Input, Sheet, StatusMessage, useToast } from "../ui";
import { awardInfo, canShare } from "./kinds";
import type { AwardChoice } from "./types";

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
  /** One, or two for an award that can be shared. */
  const [winnerIds, setWinnerIds] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  /** Answers to an earlier opening are ignored. */
  const opening = useRef(0);
  const toast = useToast();
  const { name, noteHint } = awardInfo(kind);
  const team = kind === "winner" || kind === "runner-up";
  const shares = canShare(kind);
  const title = about ? `${name}, ${about}` : name;

  async function load() {
    const mine = ++opening.current;
    setChoice(null);
    setSure(false);
    const result = await ask(() => awardChoiceAction({ kind, matchId }));
    if (mine !== opening.current) return;
    if (!result.ok) return setError(result.error);
    setChoice(result.data);
    setWinnerIds([result.data.award?.winnerId, result.data.award?.secondId].filter((id) => id != null));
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
  const winners = (choice?.candidates ?? []).filter((c) => winnerIds.includes(c.id));
  const [first, second] = winners;
  const names = winners.map((w) => w.name).join(" and ");
  const save = (announce: boolean) => first && change(
    () => saveAwardAction({ kind, matchId, winnerId: first.id, secondId: second?.id ?? null, note, announce, seen: award?.seen ?? null }),
    award?.announced ? `Corrected. ${title}: ${names}.` : announce ? `Announced. ${title}: ${names}.` : `Saved. Only admins can see it until it is announced.`,
  );
  const wanted = search.trim().toLowerCase();
  const shown = (choice?.candidates ?? []).filter((c) => winnerIds.includes(c.id) || `${c.name} ${c.detail}`.toLowerCase().includes(wanted));

  return (
    <>
      <button type="button" className={className} disabled={disabled} onClick={show}>{children}</button>
      <Sheet open={open} onClose={close} title={title} footer={choice && (
        <>
          <Button loading={busy} disabled={!first} onClick={() => void save(true)}>
            {award?.announced ? "Save correction" : first ? `Announce ${names}` : "Announce"}
          </Button>
          {award?.announced ? (
            <Button variant={sure ? "danger" : "quiet"} disabled={busy} onBlur={() => setSure(false)}
              onClick={() => (sure ? void change(() => withdrawAwardAction({ id: award.id, seen: award.seen }), `Withdrawn. ${title} is "To be announced" again.`) : setSure(true))}>
              {sure ? "Withdraw for everyone" : "Withdraw"}
            </Button>
          ) : (
            <Button variant="quiet" disabled={!first || busy} onClick={() => void save(false)}>Save, announce later</Button>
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
              {STANDARD[kind] && <p className="text-sm">{STANDARD[kind]} It is only a guide: you choose.</p>}
              <fieldset>
                <legend className="mb-2 font-semibold">{kind === "motm" ? "Players in this match, with their figures from it" : shares ? "Winner, or two who share it" : "Winner"}</legend>
                {shares && (
                  <p role="status" className="mb-2 text-sm">
                    {second ? `${names} share it. Untick one to choose someone else.` : "Tick one player, or two if they share the award."}
                  </p>
                )}
                <div className="flex flex-col">
                  {shown.map((c) => (
                    <label key={c.id} className="flex min-h-tap-console items-center gap-3 border-b border-current/25 px-2 py-1 has-checked:outline-2 has-checked:-outline-offset-2 has-disabled:opacity-60">
                      {shares ? (
                        <input type="checkbox" className="size-5 shrink-0" checked={winnerIds.includes(c.id)} disabled={winners.length === 2 && !winnerIds.includes(c.id)}
                          onChange={(e) => setWinnerIds(e.target.checked ? [...winnerIds, c.id] : winnerIds.filter((id) => id !== c.id))} />
                      ) : (
                        <input type="radio" name={`${kind}-${matchId}`} className="size-5 shrink-0" checked={winnerIds.includes(c.id)} onChange={() => setWinnerIds([c.id])} />
                      )}
                      {!team && (
                        <span className="figures w-7 shrink-0 text-center text-xl">
                          {c.rank === null ? <span aria-hidden>{"\u2013"}</span> : <><span className="sr-only">Place </span>{c.rank}</>}
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{c.name}</span>
                        <span className="block text-sm">{c.detail}</span>
                      </span>
                      {!team && <span className="max-w-[50%] text-right text-sm">{figures(kind, c.stats)}</span>}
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

const PER_MATCH = 26;

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const some = (n: number, word: string) => n > 0 && count(n, word);
const each = (goals: number, minutes: number) => `${((goals / Math.max(1, minutes)) * PER_MATCH).toFixed(1)} let in per match`;

/** The figures the place comes from, the most important first. */
function figures(kind: AwardKind, s: AwardFigures | null): string {
  if (!s || s.appearances === 0) return "Hasn't played";
  const minutes = `${s.minutesPlayed} min`;
  const parts: (string | false)[] =
    kind === "golden-boot" ? [count(s.goals, "goal"), count(s.assists, "assist"), minutes]
    : kind === "playmaker" ? [count(s.assists, "assist"), minutes]
    : kind === "golden-glove" ? (s.inGoal
      ? [count(s.inGoal.cleanSheets, "clean sheet"), each(s.inGoal.letIn, s.inGoal.minutes), savePct(s) !== null && `${savePct(s)}% saved`, count(s.saves, "save"), `${s.inGoal.minutes} min in goal`]
      : ["Never in goal"])
    : kind === "defender" ? [count(s.cleanSheets, "clean sheet"), each(s.conceded, s.minutesPlayed), some(s.goals, "goal"), some(s.assists, "assist"), minutes]
    : [count(s.rating, "point"), some(s.goals, "goal"), some(s.assists, "assist"), some(s.cleanSheets, "clean sheet"), some(s.saves, "save")];
  if (kind !== "golden-boot" && kind !== "playmaker") parts.push(some(s.yellows, "yellow card"), some(s.reds, "red card"));
  return parts.filter(Boolean).join(", ");
}

/** What the order goes by. */
const STANDARD: Partial<Record<AwardKind, string>> = {
  "golden-boot": "Ranked as at the World Cup: most goals, then assists, then fewer minutes played.",
  "golden-glove": "Goalkeepers ranked by clean sheets (no goal let in all match, for whoever was in goal longest), then goals let in per match, then the share of shots saved.",
  playmaker: "Ranked as in the Premier League: most assists, then fewer minutes played.",
  defender: "Defenders ranked by clean sheets, then goals let in while on the pitch, then goals and assists.",
  mvp: "Ranked by points, as in Fantasy Premier League: goals, assists, clean sheets and saves add, cards and goals let in take away.",
  motm: "Ranked by points from this match, as in Fantasy Premier League: goals, assists, clean sheets and saves add, cards and goals let in take away.",
};
