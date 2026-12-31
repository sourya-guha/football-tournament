"use client";

import { useState, type ReactNode } from "react";
import { Button, cx, Icon, teamPaint, TeamShirt } from "@/components/ui";
import { stageOf } from "@/lib/tournament";
import type { EventType, Player, Team } from "@/lib/types";
import { AddPlayer } from "./add-player";
import { eventClock } from "./merge";
import type { MatchView } from "./provider";
import { useShortcuts, type Recorder, type Stamp } from "./recorder";
import { AWAY_KEY_OFFSET, needsPlayer, PAD_EVENTS, PLAYER_KEYS, POSSESSION_KEY, TEAM_KEYS } from "./shortcuts";
import { eventText, playerText } from "./words";

type Mode =
  | { kind: "idle" }
  | { kind: "player"; teamId: number; playerId: string }
  | { kind: "team"; teamId: number }
  /** The event was tapped first; its time is already fixed. */
  | { kind: "event"; type: EventType; at: Stamp }
  | { kind: "assist"; eventId: string; teamId: number; scorerId: string; at: Stamp }
  | { kind: "sub"; teamId: number; offId: string | null; onId: string | null; at: Stamp }
  /** Who goes in goal, of the players already on. */
  | { kind: "keeper"; teamId: number; at: Stamp }
  /** Filling the place of someone sent off, once their 10 minutes are over. */
  | { kind: "return"; teamId: number; offId: string; at: Stamp };

const IDLE: Mode = { kind: "idle" };

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd aria-hidden className="figures rounded-control border border-current px-1 text-sm leading-4">{children}</kbd>;
}

/** Players on both sides, events in the middle. Two taps for most events, in either order. */
export function LivePad({ view, home, away, recorder, top, centre, onNeedPad, log }: {
  view: MatchView;
  home: Team;
  away: Team;
  recorder: Recorder;
  /** Takes the place of the event buttons at half time, while gambles are being opened. */
  centre?: ReactNode;
  top?: ReactNode;
  /** A player or team was picked while `centre` hides the event buttons. */
  onNeedPad?: () => void;
  log: ReactNode;
}) {
  const [chosen, setMode] = useState<Mode>(IDLE);
  const [last, setLast] = useState("");
  const { match, events, player } = view;
  // Undoing a goal also ends the question about its assist.
  const mode = chosen.kind === "assist" && events.some((e) => e.id === chosen.eventId && e.voided) ? IDLE : chosen;
  const teams = { home, away };

  const isOn = (p: Player) => view.pitch(p.teamId).some((x) => x.id === p.id);

  /** Who a prompt is asking about, or null outside a prompt. */
  const choices: Player[] | null =
    mode.kind === "assist" ? view.pitch(mode.teamId).filter((p) => p.id !== mode.scorerId)
    : mode.kind === "return" ? [...view.suspended(mode.teamId).filter((s) => s.player.id === mode.offId).map((s) => s.player), ...view.bench(mode.teamId)]
    : mode.kind === "sub" ? (mode.offId ? view.bench(mode.teamId) : view.pitch(mode.teamId))
    : mode.kind === "keeper" ? view.pitch(mode.teamId).filter((p) => p.id !== view.keeper(mode.teamId))
    : null;

  function keyOf(p: Player): string | undefined {
    if (choices) return PLAYER_KEYS[choices.findIndex((c) => c.id === p.id)];
    const i = view.pitch(p.teamId).findIndex((x) => x.id === p.id);
    return i < 0 || i >= AWAY_KEY_OFFSET ? undefined : PLAYER_KEYS[i + (p.teamId === away.id ? AWAY_KEY_OFFSET : 0)];
  }

  function save(type: EventType, teamId: number, playerId: string | null, at: Stamp, relatedPlayerId: string | null = null) {
    const who = type === "corner" ? null : playerId;
    const id = recorder.record({ type, teamId, playerId: who, relatedPlayerId }, at);
    const team = teamId === home.id ? home : away;
    const secondYellow = type === "yellow" && events.some((e) => !e.voided && e.type === "yellow" && e.playerId === playerId);
    setLast(`${eventClock(at, match)} ${eventText({ type, playerId: who, relatedPlayerId }, player)}${who ? "" : `, ${team.name}`}.${
      secondYellow ? " That is a second yellow: record the red card too if the referee shows it." : ""}`);
    setMode(type === "goal" && who ? { kind: "assist", eventId: id, teamId, scorerId: who, at } : IDLE);
  }

  function substitute(teamId: number, p: Player | null, at: Stamp) {
    if (!p) setMode({ kind: "event", type: "sub", at });
    else setMode({ kind: "sub", teamId, at, offId: isOn(p) ? p.id : null, onId: isOn(p) ? null : p.id });
  }

  function putInGoal(p: Player, at: Stamp) {
    if (isOn(p) && view.keeper(p.teamId) !== p.id) return save("keeper", p.teamId, p.id, at);
    setLast(isOn(p) ? `${playerText(p)} is already in goal.` : `${playerText(p)} is on the bench. Record the substitution first.`);
    setMode(IDLE);
  }

  function pressEvent(type: EventType) {
    const at = recorder.stamp();
    if (type === "keeper" && mode.kind === "team") return setMode({ kind: "keeper", teamId: mode.teamId, at });
    if (type === "keeper" && mode.kind === "player") return putInGoal(player(mode.playerId)!, at);
    if (type === "sub") return substitute(mode.kind === "player" ? mode.teamId : 0, mode.kind === "player" ? player(mode.playerId) : null, at);
    if (mode.kind === "player") return save(type, mode.teamId, mode.playerId, at);
    if (mode.kind === "team" && !needsPlayer(type)) return save(type, mode.teamId, null, at);
    setMode(mode.kind === "event" && mode.type === type ? IDLE : { kind: "event", type, at });
  }

  function pressPlayer(p: Player) {
    if (centre) onNeedPad?.();
    if (choices?.some((c) => c.id === p.id)) {
      if (mode.kind === "assist") {
        void recorder.edit(mode.eventId, {
          type: "goal", teamId: mode.teamId, playerId: mode.scorerId, relatedPlayerId: p.id, half: mode.at.half, clockMs: mode.at.clockMs,
        });
        setLast(`${eventClock(mode.at, match)} ${eventText({ type: "goal", playerId: mode.scorerId, relatedPlayerId: p.id }, player)}.`);
        return setMode(IDLE);
      }
      if (mode.kind === "keeper") return putInGoal(p, mode.at);
      if (mode.kind === "return") return save("sub", mode.teamId, mode.offId, mode.at, p.id);
      if (mode.kind === "sub") return save("sub", mode.teamId, mode.offId ?? p.id, mode.at, mode.offId ? p.id : mode.onId);
    }
    if (mode.kind === "event" && mode.type === "keeper") return putInGoal(p, mode.at);
    if (mode.kind === "event") return mode.type === "sub" ? substitute(p.teamId, p, mode.at) : save(mode.type, p.teamId, p.id, mode.at);
    setMode(mode.kind === "player" && mode.playerId === p.id ? IDLE : { kind: "player", teamId: p.teamId, playerId: p.id });
  }

  function pressTeam(teamId: number) {
    if (centre) onNeedPad?.();
    if (mode.kind === "event" && !needsPlayer(mode.type)) return save(mode.type, teamId, null, mode.at);
    if (mode.kind === "event" && mode.type === "keeper") return setMode({ kind: "keeper", teamId, at: mode.at });
    setMode(mode.kind === "team" && mode.teamId === teamId ? IDLE : { kind: "team", teamId });
  }

  const possessions = events.filter((e) => !e.voided && e.type === "possession" && e.half === halfOf(match.status));
  const holder = possessions.at(-1)?.teamId ?? null;
  const setPossession = (teamId: number) => {
    if (teamId !== holder) recorder.record({ type: "possession", teamId, playerId: null, relatedPlayerId: null }, recorder.stamp());
  };
  const stage = stageOf(match);
  const playing = stage === "first_half" || stage === "second_half" || stage === "golden";

  useShortcuts((s) => {
    if (s.kind === "cancel") {
      if (mode.kind === "idle") return false;
      setMode(IDLE);
      return true;
    }
    if (centre) return false;
    if (s.kind === "event") pressEvent(s.type);
    else if (s.kind === "team") pressTeam(teams[s.side].id);
    else if (s.kind === "possession") {
      if (playing) setPossession(holder === home.id ? away.id : home.id);
    } else if (s.kind === "player") {
      const p = choices
        ? choices[s.index]
        : s.index < AWAY_KEY_OFFSET ? view.pitch(home.id)[s.index] : view.pitch(away.id)[s.index - AWAY_KEY_OFFSET];
      if (!p) return false;
      pressPlayer(p);
    } else return false;
    return true;
  });

  const prompt = (() => {
    switch (mode.kind) {
      case "idle": return { text: last || "Pick a player, then what happened.", cancel: null };
      case "player": return { text: `${playerText(player(mode.playerId))}: what happened?`, cancel: "Clear" };
      case "team": return { text: `${mode.teamId === home.id ? home.name : away.name}, no player named: what happened?`, cancel: "Clear" };
      case "event": {
        const label = PAD_EVENTS.find((e) => e.type === mode.type)?.label ?? "";
        return { text: mode.type === "sub" ? "Substitution: who goes off?" : mode.type === "keeper" ? "Who goes in goal?" : needsPlayer(mode.type) ? `${label}: who?` : `${label}: which player or team?`, cancel: "Cancel" };
      }
      case "assist": return { text: `Goal saved. Who assisted ${playerText(player(mode.scorerId))}?`, cancel: "No assist" };
      case "keeper": return { text: `Who goes in goal for ${mode.teamId === home.id ? home.name : away.name}?`, cancel: "Cancel" };
      case "return": return { text: `Who comes on? ${playerText(player(mode.offId))} may return too.`, cancel: "Cancel" };
      case "sub": return {
        text: mode.offId ? `Who comes on for ${playerText(player(mode.offId))}?` : `Who goes off for ${playerText(player(mode.onId))}?`,
        cancel: "Cancel",
      };
    }
  })();

  const column = (team: Team, side: "home" | "away") => (
    <TeamColumn
      key={side}
      view={view}
      team={team}
      teamKey={TEAM_KEYS[side]}
      teamSelected={mode.kind === "team" && mode.teamId === team.id}
      selected={mode.kind === "player" ? [mode.playerId] : mode.kind === "sub" ? [mode.offId ?? mode.onId ?? ""] : []}
      choices={choices}
      keyOf={keyOf}
      onTeam={() => pressTeam(team.id)}
      onPlayer={pressPlayer}
      onReturn={(offId) => { if (centre) onNeedPad?.(); setMode({ kind: "return", teamId: team.id, offId, at: recorder.stamp() }); }}
      changingKeeper={mode.kind === "keeper" && mode.teamId === team.id}
      onKeeper={() => {
        if (centre) onNeedPad?.();
        setMode(mode.kind === "keeper" && mode.teamId === team.id ? IDLE : { kind: "keeper", teamId: team.id, at: recorder.stamp() });
      }}
    />
  );

  return (
    <div className="grid min-h-0 flex-1 gap-3 px-4 pt-3 pb-3 lg:px-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1fr)]">
      {column(home, "home")}
      <div className="flex min-h-0 flex-col gap-2">
        {top}
        {centre ?? (
          <>
            <div className={cx("flex min-h-14 shrink-0 items-center gap-3 bg-surface pl-3", mode.kind !== "idle" && "outline-2 -outline-offset-2 outline-action")}>
              <p aria-live="polite" data-testid="prompt" className={cx("min-w-0 flex-1 leading-5", mode.kind === "idle" ? "font-semibold" : "font-bold")}>{prompt.text}</p>
              {prompt.cancel && (
                <Button variant="quiet" size="console" onClick={() => setMode(IDLE)}>{prompt.cancel} <Kbd>Esc</Kbd></Button>
              )}
            </div>
            <div role="group" aria-label="Events" className="grid shrink-0 grid-cols-2 gap-2 sm:grid-cols-4">
              {PAD_EVENTS.filter((e) => e.type !== "keeper").map((e) => {
                const armed = mode.kind === "event" && mode.type === e.type;
                return (
                  <button
                    key={e.type}
                    type="button"
                    aria-pressed={armed}
                    aria-keyshortcuts={e.key}
                    onClick={() => pressEvent(e.type)}
                    className={cx(
                      "press flex min-h-tap-console items-center gap-1.5 rounded-control border px-2 text-left leading-5 font-semibold",
                      armed ? "border-action bg-action text-on-action" : "border-line bg-surface hover:border-action",
                      e.type === "sub" && "col-span-2",
                    )}
                  >
                    <Icon name={e.type} size={22} />
                    <span className="min-w-0 flex-1">{e.label}</span>
                    <Kbd>{e.key}</Kbd>
                  </button>
                );
              })}
              {[home, away].map((team) => (
                <button
                  key={team.id}
                  type="button"
                  aria-pressed={holder === team.id}
                  title={`${team.name} has the ball (${POSSESSION_KEY} switches)`}
                  disabled={!playing}
                  onClick={() => setPossession(team.id)}
                  className={cx(
                    "press flex min-h-tap-console items-center gap-2 rounded-control border px-2 text-left leading-5 font-semibold disabled:opacity-50",
                    holder === team.id ? "border-action bg-action text-on-action" : "border-muted enabled:hover:bg-raised",
                  )}
                >
                  <Icon name="possession" size={22} />
                  <span className="min-w-0 flex-1 text-sm">Ball: {team.shortName}</span>
                  {team.id === home.id && <Kbd>{POSSESSION_KEY}</Kbd>}
                </button>
              ))}
            </div>
          </>
        )}
        {log}
      </div>
      {column(away, "away")}
    </div>
  );
}

const halfOf = (status: string) => (status === "first_half" || status === "half_time" ? 1 : 2);

function TeamColumn({ view, team, teamKey, teamSelected, selected, choices, keyOf, onTeam, onPlayer, onReturn, changingKeeper, onKeeper }: {
  view: MatchView;
  team: Team;
  teamKey: string;
  teamSelected: boolean;
  selected: string[];
  choices: Player[] | null;
  keyOf: (p: Player) => string | undefined;
  onTeam: () => void;
  onPlayer: (p: Player) => void;
  onReturn: (offId: string) => void;
  changingKeeper: boolean;
  onKeeper: () => void;
}) {
  const pitch = view.pitch(team.id);
  const bench = view.bench(team.id);
  const suspended = view.suspended(team.id);
  const keeper = view.keeper(team.id);
  /** Asked who fills the place, the player who was sent off is an answer too. */
  const returning = suspended.filter((s) => choices?.some((c) => c.id === s.player.id));
  const booked = new Set(view.events.filter((e) => !e.voided && e.type === "yellow").map((e) => e.playerId));

  const tile = (p: Player) => {
    const asked = choices?.some((c) => c.id === p.id) ?? false;
    const key = keyOf(p);
    return (
      <button
        key={p.id}
        type="button"
        aria-pressed={selected.includes(p.id)}
        onClick={() => onPlayer(p)}
        className={cx(
          "press flex min-h-tap-console min-w-0 items-center gap-2 rounded-control border px-2 text-left",
          selected.includes(p.id) ? "border-action bg-action text-on-action"
            : asked ? "border-action bg-surface outline-2 -outline-offset-2 outline-action"
            : cx("border-line bg-surface hover:border-action", choices && "opacity-60"),
        )}
      >
        <span className="figures w-6 shrink-0 text-right text-lg">{p.jerseyNo}</span>
        <span className="line-clamp-2 min-w-0 flex-1 leading-5 break-words">{p.name}</span>
        {p.id === keeper && <Icon name="keeper" title="In goal" size={20} />}
        {booked.has(p.id) && <Icon name="yellow" title="Booked" size={18} />}
        {key && <Kbd>{key}</Kbd>}
      </button>
    );
  };

  const paint = teamPaint(team);
  return (
    <section aria-label={team.name} className="flex min-h-0 flex-col gap-2">
      <button
        type="button"
        aria-pressed={teamSelected}
        onClick={onTeam}
        style={paint.style}
        className={cx(
          "press flex min-h-tap-console shrink-0 items-center gap-2 rounded-control border-2 bg-team px-3 text-left text-team-ink",
          paint.pale ? "border-line hover:border-action" : "border-team",
          // Two rings, because one colour would vanish on some shirts.
          teamSelected && "shadow-[inset_0_0_0_3px_#1657e0,inset_0_0_0_6px_#ffffff]",
        )}
      >
        <TeamShirt team={team} ground={paint.ground} />
        <span className="min-w-0 flex-1 truncate headline text-xl">{team.name}</span>
        <span className="text-sm font-semibold">Whole team</span>
        <Kbd>{teamKey}</Kbd>
      </button>
      <div role="group" aria-label={`${team.name} on the pitch`} className="grid shrink-0 grid-cols-2 gap-2">{pitch.map(tile)}</div>
      <div className="flex shrink-0 items-center gap-2 text-sm text-muted">
        <h2 className="flex-1">Bench</h2>
        <Button size="console" variant="quiet" aria-pressed={changingKeeper} onClick={onKeeper}
          className={cx("text-sm", changingKeeper && "border-action! bg-action! text-on-action!")}>Change goalkeeper</Button>
        <AddPlayer matchId={view.match.id} team={team} />
      </div>
      <div role="group" aria-label={`${team.name} bench`} className="grid min-h-0 auto-rows-max grid-cols-2 gap-2 overflow-y-auto">
        {returning.map((s) => tile(s.player))}
        {bench.map(tile)}
        {bench.length === 0 && <p className="col-span-2 text-muted">Nobody on the bench.</p>}
      </div>
      {suspended.map(({ player: p, leftMs }) => (
        <div key={p.id} data-testid="suspended" className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <Icon name="red" size={18} />
          <span className="min-w-0 flex-1">{playerText(p)}</span>
          {leftMs > 0
            ? <span className="font-semibold">Off for <span className="figures text-lg">{Math.floor(Math.ceil(leftMs / 1000) / 60)}:{String(Math.ceil(leftMs / 1000) % 60).padStart(2, "0")}</span></span>
            : <Button size="console" className="w-full" onClick={() => onReturn(p.id)}>10 minutes over: bring a player on</Button>}
        </div>
      ))}
    </section>
  );
}
