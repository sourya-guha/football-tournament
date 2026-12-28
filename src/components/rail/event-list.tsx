import type { Match, OpenedGamble, Team } from "@/lib/types";
import { cx } from "../ui/cx";
import { Icon } from "../ui/icons";
import { EVENT_LABELS, eventMinute } from "../ui/labels";
import { byTime, gambleSeals, isGoal, type RailEvent } from "./layout";

function detail(e: RailEvent): string | null {
  if (e.type === "sub") {
    if (e.playerId && e.playerId === e.relatedPlayerId) return `${e.playerName ?? "A player"} back on after a red card`;
    if (e.playerName && e.relatedPlayerName) return `${e.relatedPlayerName} on for ${e.playerName}`;
    return e.playerName ? `${e.playerName} off` : null;
  }
  if (!e.playerName) return null;
  return isGoal(e) && e.relatedPlayerName ? `${e.playerName}, assisted by ${e.relatedPlayerName}` : e.playerName;
}

/** Every event in words. MatchRail includes one for screen readers; use it directly where the list should be seen. */
export function EventList({
  match,
  home,
  away,
  events,
  gambles = [],
  newestFirst = false,
}: {
  match: Match;
  home: Team | null;
  away: Team | null;
  events: RailEvent[];
  gambles?: OpenedGamble[];
  newestFirst?: boolean;
}) {
  const teamName = (id: number) => (id === home?.id ? home.name : id === away?.id ? away.name : "Unknown team");
  const shown = events.filter((e) => !e.voided && e.type !== "possession").sort(byTime);
  const isKick = (e: RailEvent) => e.type === "shootout_scored" || e.type === "shootout_missed";
  const sections = [
    { title: "First half", items: shown.filter((e) => e.half === 1 && !isKick(e)) },
    { title: "Second half", items: shown.filter((e) => e.half === 2 && !isKick(e)) },
    { title: "Penalties", items: shown.filter(isKick) },
  ].filter((s) => s.items.length > 0);
  if (newestFirst) {
    sections.reverse();
    for (const s of sections) s.items.reverse();
  }
  const seals = gambleSeals(match, events, gambles);

  if (sections.length === 0 && seals.length === 0) return <p className="text-muted">No events yet.</p>;
  return (
    <div className="flex flex-col gap-4">
      {sections.map((s) => (
        <section key={s.title}>
          <h2 className="mb-1 text-sm font-semibold text-muted">{s.title}</h2>
          <ol>
            {s.items.map((e) => (
              <li key={e.id} className="grid grid-cols-[3.5rem_1.5rem_1fr] items-start gap-x-2 border-b border-line py-2.5">
                <span className="figures text-lg leading-6">{isKick(e) ? "" : eventMinute(e, match)}</span>
                <Icon name={e.type} size={22} className={cx("mt-px", isGoal(e) || e.type === "shootout_scored" ? "text-accent" : "text-muted")} />
                <span>
                  <span className={cx(isGoal(e) && "font-semibold")}>{EVENT_LABELS[e.type]}</span>
                  {detail(e) && <span>: {detail(e)}</span>}
                  <span className="block text-sm text-muted">{teamName(e.teamId)}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      ))}
      {seals.length > 0 && (
        <section>
          <h2 className="mb-1 text-sm font-semibold text-muted">Gambles opened at half time</h2>
          <ul>
            {seals.map((g) => (
              <li key={g.side}>
                {(g.side === "home" ? home : away)?.name ?? "Unknown team"} gambled on {g.pick === "win" ? "a win" : "a loss"}
                {g.points !== null && `: ${g.points > 0 ? "+1 point" : g.points < 0 ? "\u22121 point" : "0 points"}`}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
