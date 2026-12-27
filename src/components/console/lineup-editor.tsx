"use client";

import { useEffect, useRef, useState } from "react";
import { lineupAction } from "@/app/console/actions";
import { Button, cx, StatusMessage, TeamName } from "@/components/ui";
import type { Team } from "@/lib/types";
import { AddPlayer } from "./add-player";
import { lineupInput, missingFrom, movePlayer, placesFrom, starterCount, STARTERS, type Place, type Places } from "./lineup";
import { useStore, type MatchView } from "./provider";

const CHOICES: { place: Place; label: string }[] = [
  { place: "keeper", label: "Keeper" },
  { place: "starts", label: "Starts" },
  { place: "bench", label: "Bench" },
  { place: "absent", label: "Absent" },
];

const squadOf = (view: MatchView, teamId: number) => view.state.players.filter((p) => p.teamId === teamId).sort((a, b) => a.jerseyNo - b.jerseyNo);
const entriesOf = (view: MatchView, teamId: number) => view.state.lineups.filter((l) => l.teamId === teamId);

/** What the server has, which is what Start Match will check. */
export function missingForTeam(view: MatchView, team: Team): string[] {
  const squad = squadOf(view, team.id);
  return missingFrom(squad, placesFrom(squad, entriesOf(view, team.id)));
}

/** Saves after every tap, so there is nothing to forget before Start Match. */
export function LineupEditor({ view, team }: { view: MatchView; team: Team }) {
  const store = useStore();
  const matchId = view.match.id;
  const squad = squadOf(view, team.id);
  const entries = entriesOf(view, team.id);
  /** What the organizer sees until the server has the same. */
  const [draft, setDraft] = useState<Places | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const latest = useRef<Places | null>(null);
  const saving = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const saved = placesFrom(squad, entries);
  // Someone added a moment ago is not in the draft yet.
  const places: Places = draft ? { ...Object.fromEntries(squad.map((p) => [p.id, "bench" as Place])), ...draft } : saved;
  const missing = missingFrom(squad, places);
  const previous = view.state.previousLineups.filter((l) => l.teamId === team.id);

  /** One request at a time; taps made meanwhile are sent together afterwards. */
  async function save(next: Places) {
    latest.current = next;
    setDraft(next);
    setNote(null);
    if (saving.current) return;
    saving.current = true;
    while (latest.current) {
      const sending: Places = latest.current;
      const result = await store.act(matchId, () => lineupAction({ matchId, teamId: team.id, ...lineupInput(sending) }));
      if (!mounted.current) return;
      if (!result.ok) {
        setNote(result.error);
        break;
      }
      store.mergeLineup(matchId, team.id, result.data);
      if (latest.current === sending) {
        latest.current = null;
        setDraft(null);
      }
    }
    saving.current = false;
  }

  function move(playerId: string, to: Place) {
    const next = movePlayer(places, playerId, to);
    if (next) void save(next);
    else setNote(`There are already ${STARTERS} starters. Put one on the bench first.`);
  }

  return (
    <section aria-label={`${team.name} line-up`} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="flex-1 text-lg font-semibold"><TeamName team={team} /></h2>
        {previous.length > 0 && (
          <Button size="console" variant={entries.length ? "quiet" : "primary"} onClick={() => void save(placesFrom(squad, previous))}>
            Copy from Match {previous[0]!.matchId}
          </Button>
        )}
        <AddPlayer matchId={matchId} team={team} onAdded={(p) => void save({ ...places, [p.id]: "bench" })} />
      </div>
      <p role="status" className={cx("min-h-6", missing.length === 0 && !draft && "text-win")}>
        {missing.length > 0 ? missing.join(" ") : draft ? "Saving the line-up" : "Ready to start."}{" "}
        <span className="text-dust">{starterCount(places)} of {STARTERS} starters</span>
      </p>
      {note && (
        <StatusMessage tone="error" action={draft && !note.startsWith("There are already") ? <Button size="console" variant="quiet" onClick={() => void save(draft)}>Try again</Button> : undefined}>
          {note}
        </StatusMessage>
      )}
      {squad.length === 0 ? (
        <p className="bg-cloth px-3 py-4">No players yet. Add the first one, or ask {team.captainName} to fill in the squad.</p>
      ) : (
        <ul className="bg-cloth">
          {squad.map((p) => (
            <li key={p.id} className="flex items-center gap-2 pl-2 not-last:border-b not-last:border-ground">
              <span className="figures w-7 shrink-0 text-right text-lg">{p.jerseyNo}</span>
              <span className={cx("min-w-0 flex-1 leading-5 break-words", places[p.id] === "absent" && "text-dust")}>
                {p.name} {p.position === "GK" && <span className="text-sm text-dust">Goalkeeper</span>}
              </span>
              <div role="radiogroup" aria-label={`#${p.jerseyNo} ${p.name}`} className="flex shrink-0">
                {CHOICES.map(({ place, label }) => (
                  <label
                    key={place}
                    className={cx(
                      "relative grid min-h-tap-console w-17 cursor-pointer place-items-center text-sm has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-gold",
                      places[p.id] === place
                        ? cx("font-semibold", place === "keeper" || place === "starts" ? "bg-ivory text-ground" : "bg-ribbon")
                        : "text-dust hover:bg-cloth-raised hover:text-ivory",
                    )}
                  >
                    <input type="radio" name={`place-${p.id}`} checked={places[p.id] === place} onChange={() => move(p.id, place)} className="absolute inset-0 cursor-pointer opacity-0" />
                    {label}
                  </label>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
