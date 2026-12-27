"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { matchClock } from "@/lib/tournament/clock";
import type { LiveSnapshot, Match, Player, Team } from "@/lib/types";
import { MatchRail } from "../rail/match-rail";
import { Crest } from "../shell/crest";
import { cx } from "../ui/cx";
import { EmptyState } from "../ui/empty-state";
import { formatKickoff, matchLabel } from "../ui/labels";
import { PlayerAvatar } from "../ui/player-avatar";
import { ScoreDigits } from "../ui/score-digits";
import { TeamName } from "../ui/team-name";
import { BracketView } from "./bracket-view";
import { expectedAt, formatDay, shootoutOf, sidesOf, teamOf } from "./helpers";
import { chooseHomeState, type HomeState } from "./home-state";
import { PHASES, Scoreboard, Scorers, ShootoutKicks } from "./scoreboard";
import { TableBlock } from "./table-view";
import { Countdown, StaleNotice } from "./time";
import { useServerNow, type ServerTime } from "./use-server-now";

export interface LiveSlots {
  /** Before everything else. */
  intro?: ReactNode;
  /** Laid over the score digits. */
  goalMoment?: ReactNode;
  /** Between the score and the rail. */
  gambleReveal?: ReactNode;
  /** Laid over the champion screen, for confetti. */
  championMoment?: ReactNode;
  /** After the champion, for memories. */
  afterFinal?: ReactNode;
}

type Props = LiveSlots & {
  snapshot: LiveSnapshot;
  /** From estimateServerOffset. Optional. */
  offsetMs?: number;
  /** True while refreshes are failing. The age comes from snapshot.serverNow. */
  stale?: boolean;
  /** The champion's players, for the champion screen. */
  championSquad?: Player[];
};

type StateProps<K extends HomeState["kind"]> = { state: Extract<HomeState, { kind: K }>; snapshot: LiveSnapshot; time: ServerTime };

const linkClass = "inline-flex min-h-tap items-center underline underline-offset-4";

/** The home page. Goes in a PageShell without a title: each state draws its own h1. */
export function LiveView({ snapshot, offsetMs, stale = false, championSquad = [], intro, goalMoment, gambleReveal, championMoment, afterFinal }: Props) {
  const time = { serverNow: snapshot.serverNow, offsetMs };
  // Coarse on purpose: only the clock itself needs to redraw every second.
  const nowMs = useServerNow(time, 5000);
  const state = chooseHomeState(snapshot, nowMs);
  const shared = { snapshot, time };

  return (
    <>
      {intro}
      {stale && <StaleNotice time={time} className="mb-4" />}
      <Announcer snapshot={snapshot} state={state} />
      {state.kind === "empty" && (
        <div className="flex flex-col items-center gap-6">
          <Crest size={256} priority className="size-44 md:size-64" />
          <h1 className="sr-only">Boots &amp; Brotherhood Cup</h1>
          <EmptyState title="No matches yet" className="w-full max-w-xl">The fixtures for 1 January will be here soon.</EmptyState>
        </div>
      )}
      {state.kind === "before" && <Before state={state} {...shared} />}
      {state.kind === "live" && <Live state={state} {...shared} nowMs={nowMs} goalMoment={goalMoment} gambleReveal={gambleReveal} />}
      {state.kind === "between" && <Between state={state} {...shared} />}
      {state.kind === "break" && <Break state={state} {...shared} nowMs={nowMs} />}
      {state.kind === "finished" && <Finished state={state} {...shared} squad={championSquad} moment={championMoment} after={afterFinal} />}
    </>
  );
}

/** Speaks goals and changes of phase, and nothing else. */
function Announcer({ snapshot, state }: { snapshot: LiveSnapshot; state: HomeState }) {
  const match = state.kind === "live" ? state.match : state.kind === "between" || state.kind === "break" ? state.last : null;
  const score = match && snapshot.scores[match.id];
  const sides = match && sidesOf(match, snapshot);
  const kicks = shootoutOf(score ?? undefined);
  return (
    <p role="status" className="sr-only">
      {match && score && sides && `${PHASES[match.status]}. ${sides.home?.name} ${score.home}, ${sides.away?.name} ${score.away}.`}
      {kicks && ` Penalties ${kicks.home} to ${kicks.away}.`}
    </p>
  );
}

function Before({ state, snapshot, time }: StateProps<"before">) {
  return (
    <div className="flex flex-col gap-10 md:gap-16">
      <section className="flex flex-col items-start gap-6 md:flex-row md:items-center md:gap-10 lg:gap-16">
        <Crest size={320} priority className="-ml-2 size-44 md:size-56 lg:size-80" />
        <div className="flex min-w-0 flex-col gap-4 md:gap-6">
          <h1 className="font-display text-2xl leading-none font-bold md:text-3xl">
            Boots &amp; Brotherhood Cup
            <span className="mt-2 block font-sans text-base font-normal text-dust md:text-lg">
              {formatDay(state.nextAt)}, first kickoff {formatKickoff(state.nextAt)}
            </span>
          </h1>
          <Countdown to={state.nextAt} time={time} />
        </div>
      </section>
      <NextMatch match={state.next} snapshot={snapshot} heading="First match" />
      <section>
        <h2 className="mb-3 font-display text-xl font-semibold">Six teams, one cup</h2>
        <Groups snapshot={snapshot} />
      </section>
    </div>
  );
}

function Groups({ snapshot }: { snapshot: LiveSnapshot }) {
  return (
    <div className="grid gap-6 md:grid-cols-2 md:gap-16">
      {(["A", "B"] as const).map((group) => (
        <div key={group}>
          <h3 className="text-dust">Group {group}</h3>
          <ul>
            {snapshot.teams.filter((t) => t.group === group).map((t) => (
              <li key={t.id} className="border-t border-dust/25 first:border-t-0">
                <Link href={`/teams/${t.id}`} className="flex min-h-tap items-center py-2 underline-offset-4 hover:underline">
                  <TeamName team={t} shirtSize={28} className="font-semibold" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function Live({ state, snapshot, time, nowMs, goalMoment, gambleReveal }: StateProps<"live"> & { nowMs: number; goalMoment?: ReactNode; gambleReveal?: ReactNode }) {
  const { match, next } = state;
  const sides = sidesOf(match, snapshot);
  const events = snapshot.current?.matchId === match.id ? snapshot.current.events : [];
  const clock = matchClock(match, nowMs);
  const details = [["lineups", "Line-ups"], ["stats", "Stats"], ["events", "Events"]] as const;
  return (
    <>
      <section>
        <h1 className="sr-only">{sides.home?.name ?? sides.homePlaceholder} v {sides.away?.name ?? sides.awayPlaceholder}, live</h1>
        <Scoreboard match={match} {...sides} score={snapshot.scores[match.id]} expectedAt={expectedAt(match, snapshot.schedule)} time={time} goalMoment={goalMoment} />
        {gambleReveal}
        {match.status === "penalties" && <div className="mt-4 md:mx-auto md:max-w-xl"><ShootoutKicks {...sides} events={events} /></div>}
        <div className="mt-4 flex flex-col gap-3 md:mt-6 md:gap-6">
          <MatchRail
            size="compact" match={match} home={sides.home} away={sides.away} events={events} gambles={snapshot.openedGambles}
            elapsed={clock.isRunning ? { half: clock.half, ms: clock.elapsedMs } : null}
          />
          <nav aria-label="Match details" className="flex gap-6">
            {details.map(([tab, label]) => (
              <Link key={tab} href={`/matches/${match.id}?tab=${tab}`} className={linkClass}>{label}</Link>
            ))}
          </nav>
          {/* Phones keep the rail above the fold; laptops have room for the names first. */}
          <Scorers match={match} {...sides} events={events} className="md:order-first" />
        </div>
      </section>
      <Below snapshot={snapshot} knockout={match.stage !== "group"} aside={next && <NextMatch match={next} snapshot={snapshot} />} />
    </>
  );
}

/** Table and bracket under the headline. During the knockouts the bracket comes first. */
function Below({ snapshot, knockout, aside }: { snapshot: LiveSnapshot; knockout: boolean; aside?: ReactNode }) {
  const bracket = (
    <section key="bracket">
      <h2 className="mb-3 font-display text-xl font-semibold">Knockouts</h2>
      <BracketView {...snapshot} />
    </section>
  );
  return (
    <div className="mt-10 flex flex-col gap-10 md:mt-16 md:gap-16">
      {aside}
      {knockout && bracket}
      <section>
        <h2 className="mb-3 font-display text-xl font-semibold">{knockout ? "Final table" : "Table"}</h2>
        <TableBlock data={snapshot} />
        <LeadersLink />
      </section>
    </div>
  );
}

const LeadersLink = () => <p className="mt-3"><Link href="/leaders" className={linkClass}>Top scorers, assists and saves</Link></p>;

function NextMatch({ match, snapshot, heading = "Next" }: { match: Match; snapshot: LiveSnapshot; heading?: string }) {
  const at = expectedAt(match, snapshot.schedule);
  const moved = formatKickoff(at) !== formatKickoff(match.plannedAt);
  const { home, away, homePlaceholder, awayPlaceholder } = sidesOf(match, snapshot);
  return (
    <Link href={`/matches/${match.id}`} className="-mx-4 flex items-center gap-4 bg-cloth px-4 py-4 transition-colors hover:bg-cloth-raised md:mx-0 md:gap-10 md:px-6">
      <span className="shrink-0">
        <span className="block text-dust">{heading}{moved && ", about"}</span>
        <span className="figures block text-2xl md:text-3xl">{formatKickoff(at)}</span>
      </span>
      <span className="flex min-w-0 flex-col gap-1 text-base font-semibold md:flex-row md:gap-6 md:text-lg">
        <TeamName team={home} placeholder={homePlaceholder} />
        <span aria-hidden className="hidden font-normal text-dust md:inline">v</span>
        <TeamName team={away} placeholder={awayPlaceholder} />
      </span>
      <span className="ml-auto hidden text-dust lg:block">{matchLabel(match)}</span>
    </Link>
  );
}

/** The latest result. Smaller than a live score, so the two are never confused. */
function LastResult({ match, snapshot, as: Title = "h2" }: { match: Match; snapshot: LiveSnapshot; as?: "h1" | "h2" }) {
  const sides = sidesOf(match, snapshot);
  const score = snapshot.scores[match.id];
  const events = snapshot.current?.matchId === match.id ? snapshot.current.events : [];
  return (
    <section>
      <div className="flex items-baseline justify-between gap-3">
        <Title className="font-display text-xl font-semibold">{match.walkoverWinnerId !== null ? "Walkover" : "Full time"}</Title>
        <span className="text-dust">{matchLabel(match)}</span>
      </div>
      <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-start gap-3 font-semibold md:gap-10 md:text-lg">
        <span className="flex flex-col items-start gap-2 md:items-end"><TeamShirtName team={sides.home} reverse /></span>
        <ScoreDigits home={score?.home ?? 0} away={score?.away ?? 0} shootout={shootoutOf(score)} homeName={sides.home?.name ?? "Home"} awayName={sides.away?.name ?? "Away"} className="font-normal" />
        <span className="flex flex-col items-end gap-2 text-right md:items-start md:text-left"><TeamShirtName team={sides.away} /></span>
      </div>
      <Scorers match={match} {...sides} events={events} className="mt-4" />
      <Link href={`/matches/${match.id}`} className={cx(linkClass, "mt-2 md:mx-auto md:flex md:w-fit")}>Match details</Link>
    </section>
  );
}

/** Shirt above the name on phones, beside it on laptops. */
function TeamShirtName({ team, reverse }: { team: Team | null; reverse?: boolean }) {
  return <TeamName team={team} reverse={reverse} className={cx("max-md:contents", reverse && "max-md:text-left")} />;
}

function Between({ state, snapshot }: StateProps<"between">) {
  const { last, next } = state;
  return (
    <>
      <LastResult match={last} snapshot={snapshot} as="h1" />
      <div className="mt-6"><NextMatch match={next} snapshot={snapshot} /></div>
      <Below snapshot={snapshot} knockout={next.stage !== "group"} />
    </>
  );
}

function Break({ state, snapshot, nowMs }: StateProps<"break"> & { nowMs: number }) {
  const { label, last, next, nextAt } = state;
  const due = Date.parse(nextAt) - nowMs < 60_000;
  return (
    <>
      <h1 className="font-display text-3xl font-bold">{label}</h1>
      <p className="mt-2 mb-6 text-lg text-dust">
        {due ? "Play restarts any moment now." : <>Play restarts about <span className="figures text-ivory">{formatKickoff(nextAt)}</span>.</>}
      </p>
      <TableBlock data={snapshot} />
      <LeadersLink />
      <div className="mt-10 flex flex-col gap-10">
        <NextMatch match={next} snapshot={snapshot} />
        {next.stage !== "group" && (
          <section>
            <h2 className="mb-3 font-display text-xl font-semibold">Knockouts</h2>
            <BracketView {...snapshot} />
          </section>
        )}
        <LastResult match={last} snapshot={snapshot} />
      </div>
    </>
  );
}

function Finished({ state, snapshot, squad, moment, after }: StateProps<"finished"> & { squad: Player[]; moment?: ReactNode; after?: ReactNode }) {
  const champion = teamOf(snapshot.teams, state.championId);
  return (
    <>
      {champion && (
        <section data-champion={champion.id} className="relative mb-10 flex flex-col items-center gap-4 text-center md:mb-16">
          <Crest size={256} priority className="size-44 md:size-64" />
          <h1>
            <span className="block text-lg text-dust">Champions</span>
            <span className="block font-display text-3xl font-bold break-words text-gold md:text-[5.5rem] md:leading-[0.95]">{champion.name}</span>
          </h1>
          {squad.length > 0 && (
            <ul className="flex flex-wrap justify-center gap-x-3 gap-y-4">
              {squad.map((p) => (
                <li key={p.id} className="w-18 text-sm">
                  <Link href={`/players/${p.id}`} className="flex flex-col items-center gap-1 underline-offset-4 hover:underline">
                    <PlayerAvatar player={p} size={64} />
                    <span className="w-full break-words">{p.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {moment}
        </section>
      )}
      <LastResult match={state.final} snapshot={snapshot} as={champion ? "h2" : "h1"} />
      {after && <div className="mt-10">{after}</div>}
      <Below snapshot={snapshot} knockout />
    </>
  );
}
