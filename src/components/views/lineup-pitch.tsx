import Link from "next/link";
import type { LineupEntry, Match, Player, Team } from "@/lib/types";
import type { RailEvent } from "../rail/layout";
import { cx } from "../ui/cx";
import { EmptyState } from "../ui/empty-state";
import { Icon, type IconName } from "../ui/icons";
import { eventMinute } from "../ui/labels";
import { PlayerAvatar } from "../ui/player-avatar";
import { teamPaint } from "../ui/team-colours";
import { SHIRT_PATH, TeamName } from "../ui/team-name";
import { pitchLines } from "./pitch-lines";
import type { Sides } from "./scoreboard";

type Props = Sides & { match: Match; lineups: LineupEntry[]; players: Player[]; events: RailEvent[] };

/** Starting sixes on one pitch: home at the top on phones and on the left on laptops. Benches follow. */
export function LineupPitch({ match, home, away, homePlaceholder, awayPlaceholder, lineups, players, events }: Props) {
  if (!lineups.some((l) => l.matchId === match.id)) {
    return (
      <EmptyState title="Line-ups aren't in yet">
        {match.status === "scheduled" ? "They appear shortly before kickoff." : "None were recorded for this match."}
      </EmptyState>
    );
  }
  const byId = new Map(players.map((p) => [p.id, p]));
  const squadOf = (team: Team | null, starters: boolean) =>
    lineups.flatMap((l) => {
      const player = byId.get(l.playerId);
      return l.matchId === match.id && l.teamId === team?.id && l.isStarter === starters && player ? [{ player, isKeeper: l.isKeeper }] : [];
    });
  const counted = events.filter((e) => !e.voided);
  const marks = (player: Player) => <Marks player={player} events={counted} match={match} />;

  const half = (team: Team | null, side: "home" | "away") => {
    const lines = pitchLines(squadOf(team, true));
    if (lines.length === 0) {
      return <p className="grid min-h-40 place-items-center px-4 text-center text-muted">{!team ? "Team to be decided." : match.status === "scheduled" ? `${team.name}'s line-up isn't in yet.` : `No line-up recorded for ${team.name}.`}</p>;
    }
    return (
      <div className={cx("flex justify-around gap-2 px-1 py-4 md:min-w-0 md:px-3", side === "home" ? "flex-col md:flex-row" : "flex-col-reverse md:flex-row-reverse")}>
        {lines.map((line) => (
          <ul key={line.map((p) => p.id).join()} className="flex justify-evenly gap-1 md:flex-1 md:flex-col md:items-center">
            {line.map((player) => (
              <li key={player.id} className="min-w-0 basis-20">
                <Link href={`/players/${player.id}`} className="group flex flex-col items-center gap-1 text-center text-sm leading-4">
                  <span className="relative">
                    {player.photoUrl ? <PlayerAvatar player={player} size={40} /> : <NumberedShirt team={team} number={player.jerseyNo} />}
                    <span className="absolute -top-1 left-[calc(100%-0.375rem)] flex">{marks(player)}</span>
                  </span>
                  <span className="line-clamp-2 w-full break-words group-hover:underline">
                    {player.photoUrl && <span className="figures text-muted">{player.jerseyNo} </span>}
                    {player.name}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ))}
      </div>
    );
  };

  return (
    <div>
      <div className="flex justify-between gap-6 pb-2 font-bold">
        <TeamName team={home} placeholder={homePlaceholder} />
        <TeamName team={away} placeholder={awayPlaceholder} reverse className="max-md:hidden" />
      </div>
      <div className="night relative -mx-4 grid grid-rows-2 bg-surface md:mx-0 md:rounded-card md:min-h-[26rem] md:grid-cols-2 md:grid-rows-1">
        <Markings />
        {half(home, "home")}
        {half(away, "away")}
      </div>
      <TeamName team={away} placeholder={awayPlaceholder} className="pt-2 font-bold md:hidden" />
      <div className="mt-6 grid gap-6 md:grid-cols-2 md:gap-16">
        {[home, away].map((team) => {
          const bench = squadOf(team, false);
          return (
            team && lineups.some((l) => l.matchId === match.id && l.teamId === team.id) && (
              <section key={team.id}>
                <h3 className="font-bold">{team.name} bench</h3>
                {bench.length === 0 ? (
                  <p className="py-2">No substitutes named.</p>
                ) : (
                  <ul>
                    {bench.map(({ player }) => (
                      <li key={player.id} className="border-t border-line first:border-t-0">
                        <Link href={`/players/${player.id}`} className="flex min-h-tap items-center gap-3 underline-offset-4 hover:underline">
                          <span className="figures w-6 text-right text-lg text-muted">{player.jerseyNo}</span>
                          <span className="min-w-0 break-words">{player.name}</span>
                          <span className="flex">{marks(player)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )
          );
        })}
      </div>
    </div>
  );
}

/** For a player without a photo: their team's shirt with their number on it. */
function NumberedShirt({ team, number }: { team: Team | null; number: number }) {
  const paint = teamPaint(team);
  return (
    <svg aria-hidden viewBox="0 0 32 32" width={50} height={50}>
      <path d={SHIRT_PATH} fill={paint.colour} stroke="var(--color-shirt-line)" strokeWidth="1.2" strokeLinejoin="round" />
      <text x="16" y="23" textAnchor="middle" fill={paint.ink} fontSize="13" className="figures">{number}</text>
    </svg>
  );
}

/** Goals, cards and substitutions beside a name. */
function Marks({ player, events, match }: { player: Player; events: RailEvent[]; match: Match }) {
  const list = events.flatMap((e): { icon: IconName; text: string; className?: string }[] => {
    const at = eventMinute(e, match);
    if (e.type === "sub" && e.playerId === e.relatedPlayerId) return e.playerId === player.id ? [{ icon: "sub", text: `Back on ${at}`, className: "text-good" }] : [];
    if (e.type === "sub") {
      if (e.playerId === player.id) return [{ icon: "sub", text: `Off ${at}`, className: "text-bad" }];
      if (e.relatedPlayerId === player.id) return [{ icon: "sub", text: `On ${at}`, className: "text-good" }];
    }
    if (e.playerId !== player.id) return [];
    if (e.type === "goal" || e.type === "penalty_goal") return [{ icon: "goal", text: `Goal ${at}` }];
    if (e.type === "keeper") return [{ icon: "keeper", text: `In goal from ${at}` }];
    if (e.type === "yellow" || e.type === "red") return [{ icon: e.type, text: `${e.type === "red" ? "Red" : "Yellow"} card ${at}` }];
    return [];
  });
  // Rolling subs can pile up, so each kind is drawn once and the title says when.
  const kinds = new Map<string, typeof list>();
  for (const m of list) {
    const key = m.icon + (m.className ?? "");
    kinds.set(key, [...(kinds.get(key) ?? []), m]);
  }
  return [...kinds].map(([key, [first, ...rest]]) => (
    <span key={key} title={[first, ...rest].map((m) => m!.text).join(", ")} className="flex items-center rounded-control bg-page">
      <Icon name={first!.icon} size={16} title={[first, ...rest].map((m) => m!.text).join(", ")} className={first!.className} />
      {rest.length > 0 && first!.icon === "goal" && <span aria-hidden className="figures pr-0.5 text-sm">{rest.length + 1}</span>}
    </span>
  ));
}

function Markings() {
  const line = "absolute border-white/25";
  return (
    <div aria-hidden className="pointer-events-none absolute inset-2 border-2 border-white/25">
      <span className={cx(line, "top-1/2 right-0 left-0 border-t-2 md:top-0 md:right-auto md:bottom-0 md:left-1/2 md:border-t-0 md:border-l-2")} />
      <span className={cx(line, "top-1/2 left-1/2 size-24 -translate-1/2 rounded-full border-2")} />
      <span className={cx(line, "top-0 left-1/2 h-16 w-44 -translate-x-1/2 border-2 border-t-0 md:top-1/2 md:left-0 md:h-44 md:w-16 md:translate-x-0 md:-translate-y-1/2 md:border-t-2 md:border-l-0")} />
      <span className={cx(line, "bottom-0 left-1/2 h-16 w-44 -translate-x-1/2 border-2 border-b-0 md:top-1/2 md:right-0 md:bottom-auto md:left-auto md:h-44 md:w-16 md:translate-x-0 md:-translate-y-1/2 md:border-r-0 md:border-b-2")} />
    </div>
  );
}

