import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { PageShell } from "@/components/shell";
import { LeadersView, LiveView, MatchAwards, MatchView, MatchesView, PlayerView, TableView, TeamView, TeamsView, expectedAt, sidesOf, type MatchTab } from "@/components/views";
import { playerStats } from "@/lib/tournament/stats";
import type { LiveSnapshot } from "@/lib/types";
import { players, tournamentAt, type Sample } from "./sample";

export const metadata: Metadata = { title: "View preview", robots: { index: false } };

const before = () => tournamentAt("", { day: "2026-12-27T10:15:00+05:30" });
const nothing = (): LiveSnapshot => ({ ...before().snapshot, teams: [], matches: [], schedule: [], standings: [], gambles: [] });

const matchView = ({ snapshot, events, lineups }: Sample, id: number, tab?: MatchTab, stale = false, medal?: string) => {
  const match = snapshot.matches.find((m) => m.id === id)!;
  const awards = medal ? [{ id: `award/${medal}`, kind: "motm" as const, matchId: id, winner: medal, detail: "Two goals and an assist" }] : [];
  return (
    <MatchAwards initial={{ madeAt: "9999", awards, matches: [] }}>
      <MatchView
        match={match} {...sidesOf(match, snapshot)} expectedAt={expectedAt(match, snapshot.schedule)} events={events} lineups={lineups} players={players}
        gambles={snapshot.openedGambles} serverNow={snapshot.serverNow} tab={tab} stale={stale}
      />
    </MatchAwards>
  );
};
const teamView = (at: Sample, id: number) => <TeamView team={at.snapshot.teams[id - 1]!} players={players} data={at.snapshot} />;
const playerView = ({ snapshot, events, lineups }: Sample, id: string) => (
  <PlayerView player={players.find((p) => p.id === id)!} teams={snapshot.teams} matches={snapshot.matches} events={events} lineups={lineups} serverNow={snapshot.serverNow} />
);
const leadersView = ({ snapshot, events, lineups }: Sample) => (
  <LeadersView stats={playerStats(events, snapshot.matches, lineups, Date.parse(snapshot.serverNow))} players={players} teams={snapshot.teams} />
);
/** Data that stopped arriving two minutes ago. */
const frozen = (at: Sample) => ({ snapshot: at.snapshot, offsetMs: Date.parse(at.snapshot.serverNow) + 130_000 - Date.now(), stale: true });

const VIEWS: Record<string, { label: string; title?: string; /** Ends in navy, so it meets the footer. */ flush?: boolean; view: () => ReactNode }> = {
  "home-before": { label: "Home, before the event", view: () => <LiveView {...before()} /> },
  "home-first-half": { label: "Home, first half", view: () => <LiveView {...tournamentAt("09:39")} /> },
  "home-half-time": { label: "Home, half time", view: () => <LiveView {...tournamentAt("09:45")} /> },
  "home-live": { label: "Home, second half", view: () => <LiveView {...tournamentAt("09:54")} /> },
  "home-stale": { label: "Home, connection lost", view: () => <LiveView {...frozen(tournamentAt("09:54"))} /> },
  "home-between": { label: "Home, between matches, running late", view: () => <LiveView {...tournamentAt("10:44", { late: 7 })} /> },
  "home-walkover": { label: "Home, after a walkover", view: () => <LiveView {...tournamentAt("11:20")} /> },
  "home-lunch": { label: "Home, lunch", view: () => <LiveView {...tournamentAt("13:40")} /> },
  "home-break": { label: "Home, break before the knockouts", view: () => <LiveView {...tournamentAt("15:36")} /> },
  "home-penalties": { label: "Home, eliminator on penalties", view: () => <LiveView {...tournamentAt("17:25")} /> },
  "home-champion": { label: "Home, after the final", view: () => <LiveView {...tournamentAt("19:30")} championSquad={players.filter((p) => p.teamId === 4)} /> },
  "home-empty": { label: "Home, no data", view: () => <LiveView snapshot={nothing()} /> },
  "table-before": { label: "Table, before the event", title: "Table", view: () => <TableView {...before()} /> },
  "table-live": { label: "Table, during a match", title: "Table", view: () => <TableView {...tournamentAt("12:40")} /> },
  "table-final": { label: "Table, group matches done", title: "Table", view: () => <TableView {...tournamentAt("15:36")} /> },
  "table-empty": { label: "Table, no data", title: "Table", view: () => <TableView snapshot={nothing()} /> },
  "matches-before": { label: "Matches, before the event", flush: true, view: () => <MatchesView {...before()} /> },
  "matches-late": { label: "Matches, live and running late", flush: true, view: () => <MatchesView {...tournamentAt("13:20", { late: 6 })} /> },
  "matches-knockouts": { label: "Matches, knockouts under way", flush: true, view: () => <MatchesView {...tournamentAt("17:31")} /> },
  "matches-done": { label: "Matches, all finished", flush: true, view: () => <MatchesView {...tournamentAt("19:30")} /> },
  "matches-empty": { label: "Matches, no data", flush: true, view: () => <MatchesView snapshot={nothing()} /> },
  "match-scheduled": { label: "Match, not started", view: () => matchView(before(), 1) },
  "match-placeholder": { label: "Match, final with unknown teams", view: () => matchView(before(), 13) },
  "match-lineups": { label: "Match, line-ups", view: () => matchView(tournamentAt("09:58"), 1, "lineups") },
  "match-stats": { label: "Match, stats", view: () => matchView(tournamentAt("09:58"), 1, "stats") },
  "match-players": { label: "Match, player stats", view: () => matchView(tournamentAt("10:03"), 1, "players") },
  "match-events": { label: "Match, events", view: () => matchView(tournamentAt("10:03"), 1, "events") },
  "match-medal": { label: "Match, Man of the Match announced", view: () => matchView(tournamentAt("10:03"), 1, undefined, false, "Dipto") },
  "match-one-squad": { label: "Match, one team without players", view: () => matchView(tournamentAt("12:58"), 6) },
  "match-walkover": { label: "Match, walkover", view: () => matchView(tournamentAt("12:58"), 4) },
  "match-shootout": { label: "Match, won on penalties", view: () => matchView(tournamentAt("19:30"), 13, "events") },
  "match-stale": { label: "Match, connection lost", view: () => matchView(tournamentAt("09:58"), 1, "stats", true) },
  "teams-before": { label: "Teams, before the event", title: "Teams", view: () => <TeamsView {...before().snapshot} /> },
  teams: { label: "Teams, with positions", title: "Teams", view: () => <TeamsView {...tournamentAt("15:36").snapshot} /> },
  "teams-empty": { label: "Teams, no data", title: "Teams", view: () => <TeamsView teams={[]} standings={[]} /> },
  team: { label: "Team", view: () => teamView(tournamentAt("19:30"), 4) },
  "team-long": { label: "Team, long name, live", view: () => teamView(tournamentAt("13:20"), 2) },
  "team-no-players": { label: "Team, no players", view: () => teamView(tournamentAt("11:20"), 1) },
  player: { label: "Player", view: () => playerView(tournamentAt("19:30"), "p4-10") },
  "player-long": { label: "Player, long name, no photo", view: () => playerView(tournamentAt("19:30"), "p4-21") },
  "player-unused": { label: "Player, yet to play", view: () => playerView(before(), "p5-9") },
  leaders: { label: "Leaders", title: "Leaders", view: () => leadersView(tournamentAt("19:30")) },
  "leaders-early": { label: "Leaders, early on", title: "Leaders", view: () => leadersView(tournamentAt("09:40")) },
  "leaders-empty": { label: "Leaders, nothing yet", title: "Leaders", view: () => leadersView(before()) },
};

export default async function ViewsPreview({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const { show } = await searchParams;
  const chosen = show ? VIEWS[show] : undefined;
  if (chosen) return <PageShell title={chosen.title} className={chosen.flush ? "pb-0!" : undefined}>{chosen.view()}</PageShell>;
  return (
    <PageShell title="View preview">
      <ul className="md:columns-2">
        {Object.entries(VIEWS).map(([id, { label }]) => (
          <li key={id}>
            <Link href={`/preview/views?show=${id}`} className="inline-flex min-h-tap items-center font-bold text-accent underline underline-offset-4">{label}</Link>
          </li>
        ))}
      </ul>
    </PageShell>
  );
}
