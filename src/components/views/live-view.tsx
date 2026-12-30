"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { matchClock, stageOf } from "@/lib/tournament/clock";
import type { LiveSnapshot, Match, Player } from "@/lib/types";
import { Countdown } from "../home/countdown";
import { Parade } from "../home/parade";
import { ChampionMoment } from "../motion";
import { MatchRail } from "../rail/match-rail";
import { Crest } from "../shell/crest";
import { CREDIT } from "../shell/credit";
import { StadiumBackdrop } from "../shell/stadium";
import { REPORTING_TIME, VenueLink } from "../shell/venue";
import { cx } from "../ui/cx";
import { EmptyState } from "../ui/empty-state";
import { formatKickoff, matchLabel } from "../ui/labels";
import { PlayerAvatar } from "../ui/player-avatar";
import { ScoreDigits } from "../ui/score-digits";
import { TeamName } from "../ui/team-name";
import { BracketView } from "./bracket-view";
import { expectedAt, formatDay, shootoutOf, sidesOf, teamOf } from "./helpers";
import { chooseHomeState, type HomeState } from "./home-state";
import { PHASES, Scoreboard, Scorers, ShootoutKicks, type GoalFeed } from "./scoreboard";
import { TableBlock } from "./table-view";
import { StaleNotice } from "./time";
import { useServerNow, type ServerTime } from "./use-server-now";

export interface LiveSlots {
  /** New goals, from useGoals. */
  goals?: GoalFeed;
  /** Instead of the finished champion screen, to play the ceremony. */
  championMoment?: ReactNode;
}

type Props = LiveSlots & {
  snapshot: LiveSnapshot;
  /** From estimateServerOffset. Optional. */
  offsetMs?: number;
  /** True while refreshes are failing. The age comes from snapshot.serverNow. */
  stale?: boolean;
  /** The champion's players, for the champion screen. */
  championSquad?: Player[];
  /** From useLive: a new number means the changes that came with it are old news. */
  epoch?: number;
};

type StateProps<K extends HomeState["kind"]> = { state: Extract<HomeState, { kind: K }>; snapshot: LiveSnapshot; time: ServerTime };

const linkClass = "inline-flex min-h-tap items-center font-bold text-accent underline underline-offset-4";
const mainClass = "headline text-center text-title";

/**
 * The home page down to the matches. Goes in a PageShell without a title: each state draws its own h1.
 *
 * The table comes straight after the headline in every state, both on the stadium. It, the bracket and the moving
 * matches keep their keys, so they stay mounted when the whistle changes the state: rows can slide to their new
 * places and the matches don't jump. That is why the stadium lies behind as a sibling instead of wrapping them.
 */
export function LiveView({ snapshot, offsetMs, stale = false, championSquad = [], epoch, goals, championMoment }: Props) {
  const time = { serverNow: snapshot.serverNow, offsetMs };
  // Coarse on purpose: only the clock itself needs to redraw every second.
  const nowMs = useServerNow(time, 5000);
  const state = chooseHomeState(snapshot, nowMs);
  const shared = { snapshot, time };
  const knockout = state.kind === "finished" || (state.kind === "live" ? state.match : state.kind === "empty" ? null : state.next)?.stage !== "group";
  const more = moreFor(state, snapshot, championSquad);

  return (
    <>
      {stale && <StaleNotice time={time} className="mb-4" />}
      <Announcer snapshot={snapshot} state={state} />
      <div className={cx("grid grid-cols-[minmax(0,1fr)]", !stale && "page-top")}>
        <StadiumBackdrop key="lights" className="page-bleed-x relative col-start-1 row-start-1 row-end-3" />
        <div key="top" className="night z-1 col-start-1 row-start-1 bg-transparent pt-3 pb-4">
          {state.kind !== "live" && <CupTitle as={state.kind === "before" || state.kind === "empty" ? "h1" : "p"} />}
          {state.kind === "empty" && <Empty />}
          {state.kind === "before" && <Before state={state} {...shared} />}
          {state.kind === "live" && <Live state={state} {...shared} nowMs={nowMs} goals={goals} />}
          {state.kind === "between" && <Between state={state} {...shared} />}
          {state.kind === "break" && <Break state={state} {...shared} nowMs={nowMs} />}
          {state.kind === "finished" && <Finished state={state} {...shared} moment={championMoment} />}
          <p className="mt-2 text-center font-semibold">{CREDIT}</p>
        </div>
        {snapshot.standings.length > 0 && (
          <section key="table" className="z-1 col-start-1 row-start-2 pb-10">
            <TableBlock data={snapshot} epoch={epoch} heading={<h2>{state.kind !== "empty" && knockout ? "Final table" : "Points table"}</h2>} />
          </section>
        )}
        <div key="more" className="night page-bleed">{more}</div>
        <Parade key="matches" day={snapshot} />
        {state.kind !== "empty" && knockout && (
          <section key="bracket" className="night page-bleed pt-10 pb-4 md:pt-16 md:pb-10">
            <h2 className="headline text-section">Road to the Final</h2>
            <BracketView {...snapshot} epoch={epoch} />
          </section>
        )}
      </div>
    </>
  );
}

/** Under the table, so that the table stays in sight. */
function moreFor(state: HomeState, snapshot: LiveSnapshot, squad: Player[]): ReactNode {
  switch (state.kind) {
    case "live":
      return <LiveMore state={state} snapshot={snapshot} />;
    case "between":
      return <LastMatch match={state.last} snapshot={snapshot} />;
    case "break":
      return <div className="flex flex-col gap-4"><MatchLink match={state.last} snapshot={snapshot} heading="Last result" /><LeadersLink /></div>;
    case "finished":
      return <FinalMore state={state} snapshot={snapshot} squad={squad} />;
    default:
      return null;
  }
}

/** Speaks goals and changes of phase, and nothing else. */
function Announcer({ snapshot, state }: { snapshot: LiveSnapshot; state: HomeState }) {
  const match = state.kind === "live" ? state.match : state.kind === "between" || state.kind === "break" ? state.last : null;
  const score = match && snapshot.scores[match.id];
  const sides = match && sidesOf(match, snapshot);
  const kicks = shootoutOf(score ?? undefined);
  return (
    <p role="status" className="sr-only">
      {match && score && sides && `${PHASES[stageOf(match)]}. ${sides.home?.name} ${score.home}, ${sides.away?.name} ${score.away}.`}
      {kicks && ` Penalties ${kicks.home} to ${kicks.away}.`}
    </p>
  );
}

function Live({ state, snapshot, time, nowMs, goals }: StateProps<"live"> & { nowMs: number; goals?: GoalFeed }) {
  const { match } = state;
  const sides = sidesOf(match, snapshot);
  const events = snapshot.current?.matchId === match.id ? snapshot.current.events : [];
  const clock = matchClock(match, nowMs);
  return (
    <>
      <h1 className="sr-only">{sides.home?.name ?? sides.homePlaceholder} v {sides.away?.name ?? sides.awayPlaceholder}, live</h1>
      <Scoreboard match={match} {...sides} score={snapshot.scores[match.id]} expectedAt={expectedAt(match, snapshot.schedule)} time={time} goals={goals} />
      {match.status === "penalties" && <div className="mt-4 md:mx-auto md:max-w-xl"><ShootoutKicks {...sides} events={events} /></div>}
      <MatchRail
        size="compact" match={match} home={sides.home} away={sides.away} events={events} gambles={snapshot.openedGambles}
        elapsed={clock.isRunning ? { half: clock.half, ms: clock.elapsedMs } : null} className="mx-auto mt-2 max-w-[62.5rem] px-4"
      />
    </>
  );
}

/** Who scored, the way to the match page, and what comes next: under the table, so the table stays in sight. */
function LiveMore({ state, snapshot }: Pick<StateProps<"live">, "state" | "snapshot">) {
  const { match, next } = state;
  const events = snapshot.current?.matchId === match.id ? snapshot.current.events : [];
  const details = [["lineups", "Line-ups"], ["stats", "Stats"], ["events", "Events"]] as const;
  return (
    <div className="flex flex-col gap-6">
      <Scorers match={match} {...sidesOf(match, snapshot)} events={events} />
      <div className="flex flex-wrap gap-x-6">
        <nav aria-label="Match details" className="flex gap-6">
          {details.map(([tab, label]) => (
            <Link key={tab} href={`/matches/${match.id}?tab=${tab}`} className={linkClass}>{label}</Link>
          ))}
        </nav>
        <LeadersLink />
      </div>
      {next && <MatchLink match={next} snapshot={snapshot} heading="Next" />}
    </div>
  );
}

const LeadersLink = () => <p><Link href="/leaders" className={linkClass}>Top scorers, assists and saves</Link></p>;

/** One match in a row: its time, or its score once it is over. */
function MatchLink({ match, snapshot, heading }: { match: Match; snapshot: LiveSnapshot; heading: string }) {
  const at = expectedAt(match, snapshot.schedule);
  const over = match.status === "finished";
  const moved = !over && formatKickoff(at) !== formatKickoff(match.plannedAt);
  const { home, away, homePlaceholder, awayPlaceholder } = sidesOf(match, snapshot);
  const score = snapshot.scores[match.id];
  return (
    <Link href={`/matches/${match.id}`} className="press flex items-center gap-4 rounded-card bg-surface px-4 py-3 transition-colors hover:bg-raised md:gap-10 md:px-6">
      <span className="shrink-0">
        <span className="block text-muted">{heading}{moved && ", about"}</span>
        {over
          ? <ScoreDigits home={score?.home ?? 0} away={score?.away ?? 0} shootout={shootoutOf(score)} homeName={home?.name ?? "Home"} awayName={away?.name ?? "Away"} className="items-start!" />
          : <span className="figures block text-2xl leading-none md:text-3xl">{formatKickoff(at)}</span>}
      </span>
      <span className="flex min-w-0 flex-col gap-1 font-bold md:flex-row md:gap-6 md:text-lg">
        <TeamName team={home} placeholder={homePlaceholder} />
        <span aria-hidden className="hidden font-normal text-muted md:inline">v</span>
        <TeamName team={away} placeholder={awayPlaceholder} />
      </span>
      {heading !== matchLabel(match) && <span className="ml-auto hidden text-muted lg:block">{matchLabel(match)}</span>}
    </Link>
  );
}

/** Not during a match, when the score needs the room. */
function CupTitle({ as: Name }: { as: "h1" | "p" }) {
  return (
    <div data-testid="cup-title" className="mb-5 text-center">
      <p className="font-semibold">RKMVNDP MB-22 Batch presents</p>
      <Name className="headline text-[clamp(1.75rem,9vw,4rem)]">Boots &amp; Brotherhood Cup</Name>
      <p className="font-bold md:text-lg">Season 1, 2027–2028</p>
    </div>
  );
}

function Empty() {
  return (
    <div className="flex flex-col items-center gap-6 pb-6">
      <Crest size={256} priority className="size-44 md:size-64" />
      <EmptyState title="No matches yet" className="day w-full max-w-xl">The fixtures for 1 January will be here soon.</EmptyState>
    </div>
  );
}

function Before({ state, snapshot, time }: StateProps<"before">) {
  const { next, nextAt } = state;
  return (
    <>
      <Countdown to={nextAt} time={time} />
      <div className="mt-4"><Board match={next} snapshot={snapshot} time={time} /></div>
      <p className="mt-4 text-center font-bold md:text-lg">{formatDay(nextAt)}, first kickoff {formatKickoff(nextAt)}</p>
      <p className="text-center md:text-lg">Teams report at {REPORTING_TIME}</p>
      <p className="text-center md:text-lg"><VenueLink /></p>
    </>
  );
}

function Board({ match, snapshot, time }: { match: Match; snapshot: LiveSnapshot; time: ServerTime }) {
  return <Scoreboard match={match} {...sidesOf(match, snapshot)} score={snapshot.scores[match.id]} expectedAt={expectedAt(match, snapshot.schedule)} time={time} />;
}

/** The last result stays on the board. It has no Live mark or clock, so it can't be taken for a match being played. */
function Between({ state, snapshot, time }: StateProps<"between">) {
  const { last, next, nextAt } = state;
  const { home, away, homePlaceholder, awayPlaceholder } = sidesOf(next, snapshot);
  return (
    <>
      <h1 className="sr-only">{last.walkoverWinnerId !== null ? "Walkover" : "Full time"}</h1>
      <Board match={last} snapshot={snapshot} time={time} />
      <p className="mt-2 text-center text-balance">
        No match right now. Next is{" "}
        <Link href={`/matches/${next.id}`} className="py-3 font-bold underline underline-offset-4">
          {matchLabel(next)}, about {formatKickoff(nextAt)}
        </Link>
        <span className="block font-semibold">{home?.name ?? homePlaceholder} v {away?.name ?? awayPlaceholder}</span>
      </p>
    </>
  );
}

function LastMatch({ match, snapshot }: { match: Match; snapshot: LiveSnapshot }) {
  const events = snapshot.current?.matchId === match.id ? snapshot.current.events : [];
  return (
    <>
      <Scorers match={match} {...sidesOf(match, snapshot)} events={events} />
      <div className="flex flex-wrap gap-x-6">
        <Link href={`/matches/${match.id}`} className={linkClass}>Match details</Link>
        <LeadersLink />
      </div>
    </>
  );
}

function Break({ state, snapshot, time, nowMs }: StateProps<"break"> & { nowMs: number }) {
  const { label, next, nextAt } = state;
  const due = Date.parse(nextAt) - nowMs < 60_000;
  return (
    <>
      <h1 className={mainClass}>{label}</h1>
      <p className="mt-1 mb-3 text-center text-lg font-semibold">
        {due ? "Play restarts any moment now." : <>Play restarts about <span className="figures text-xl">{formatKickoff(nextAt)}</span>.</>}
      </p>
      <Board match={next} snapshot={snapshot} time={time} />
    </>
  );
}

function Finished({ state, snapshot, time, moment }: StateProps<"finished"> & { moment?: ReactNode }) {
  const { final, championId } = state;
  const champion = teamOf(snapshot.teams, championId);
  if (!champion) {
    return (
      <>
        <h1 className="sr-only">Full time</h1>
        <Board match={final} snapshot={snapshot} time={time} />
      </>
    );
  }
  return <div data-champion={champion.id}>{moment ?? <ChampionMoment team={champion} play={false} headingLevel="h1" />}</div>;
}

/** How the final ended, and the champions' squad. */
function FinalMore({ state, snapshot, squad }: { state: Extract<HomeState, { kind: "finished" }>; snapshot: LiveSnapshot; squad: Player[] }) {
  const { final, championId } = state;
  const champion = teamOf(snapshot.teams, championId);
  return (
    <div className="flex flex-col gap-6">
      {champion && <MatchLink match={final} snapshot={snapshot} heading={matchLabel(final)} />}
      <LastMatch match={final} snapshot={snapshot} />
      {champion && squad.length > 0 && (
        <section>
          <h2 className="headline mb-4 text-section">The champions</h2>
          <ul aria-label={`${champion.name} squad`} className="flex flex-wrap gap-x-4 gap-y-5">
            {squad.map((player) => (
              <li key={player.id} className="w-18 text-center">
                <Link href={`/players/${player.id}`} className="press flex w-full flex-col items-center gap-1 underline-offset-4 hover:underline">
                  <PlayerAvatar player={player} size={72} />
                  <span className="w-full text-sm leading-4 break-words">{player.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
