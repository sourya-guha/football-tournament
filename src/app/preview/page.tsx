import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { EventList, MatchRail } from "@/components/rail";
import { Crest, PageShell, SiteHeader } from "@/components/shell";
import {
  Button, EmptyState, FixtureRow, Icon, LiveBadge, PlayerAvatar, ScoreDigits, Skeleton, SkeletonGroup, StandingsTable, StatBar,
  StatusMessage, Tabs, TeamName, TeamShirt, iconNames,
} from "@/components/ui";
import { ButtonDemos, FormDemos } from "./demos";
import { at, crowdedEvents, event, gambles, match, standings, teams, usualEvents } from "./sample";

export const metadata: Metadata = { title: "Component preview", robots: { index: false } };

const [np, khela, revengers, inter, gooners, comeback] = teams;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-16">
      <h2 className="mb-4 font-display text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Case({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div data-case={label}>
      <h3 className="mb-3 text-dust">{label}</h3>
      {children}
    </div>
  );
}

const started = { h1StartedAt: at(0) };
const secondHalf = match({ ...started, status: "second_half", h1EndedAt: at(13.5), h2StartedAt: at(16) });
const finished = match({ ...started, status: "finished", h1EndedAt: at(15), h2StartedAt: at(17), h2EndedAt: at(32), h1StoppageS: 120, h2StoppageS: 120 });

export default function Preview() {
  if (process.env.NODE_ENV === "production") notFound();
  const sides = { home: inter, away: gooners };
  return (
    <PageShell>
      <section data-case="Live match">
        <h1 className="sr-only">Component preview</h1>
        <div className="flex items-baseline justify-between">
          <LiveBadge phase="second half" />
          <span className="figures text-xl">21:34</span>
        </div>
        <div className="mt-2 mb-6 grid grid-cols-2 items-center gap-x-3 gap-y-4 font-display text-xl font-semibold md:grid-cols-[1fr_auto_1fr] md:gap-x-10 md:text-3xl">
          <TeamName team={inter} className="justify-self-start md:justify-self-end" />
          <TeamName team={gooners} reverse className="justify-self-end md:order-last md:flex-row md:justify-self-start md:text-left" />
          <ScoreDigits size="hero" home={2} away={1} homeName={inter.name} awayName={gooners.name} className="col-span-2 md:col-span-1" />
        </div>
        <MatchRail {...sides} size="compact" match={secondHalf} events={usualEvents} gambles={gambles} elapsed={{ half: 2, ms: 514_000 }} />
      </section>

      <Section title="Match rail">
        <div className="flex flex-col gap-10">
          <Case label="Second half, live">
            <MatchRail {...sides} match={secondHalf} events={usualEvents} gambles={gambles} elapsed={{ half: 2, ms: 514_000 }} />
          </Case>
          <Case label="First half, into stoppage">
            <MatchRail {...sides} match={match({ ...started, status: "first_half", h1StoppageS: 60 })} events={usualEvents.slice(0, 4)} elapsed={{ half: 1, ms: 815_000 }} />
          </Case>
          <Case label="Half time, one gamble opened">
            <MatchRail {...sides} match={match({ ...started, status: "half_time", h1EndedAt: at(14) })} events={usualEvents.slice(0, 4)} gambles={gambles.slice(1)} elapsed={null} />
          </Case>
          <Case label="Finished, crowded, 13+2 halves">
            <MatchRail {...sides} match={finished} events={crowdedEvents} gambles={gambles} elapsed={null} />
          </Case>
          <Case label="Compact, crowded">
            <MatchRail {...sides} size="compact" match={finished} events={crowdedEvents} gambles={gambles} elapsed={null} />
          </Case>
          <Case label="Not started">
            <MatchRail {...sides} match={match()} events={[]} elapsed={null} />
          </Case>
        </div>
      </Section>

      <Section title="Table">
        <div className="-mx-4 md:mx-0 [&>div>div]:px-4 md:[&>div>div]:px-0">
          <StandingsTable rows={standings} teams={[...teams]} />
        </div>
      </Section>

      <Section title="Fixtures">
        <div className="-mx-4 md:-mx-6">
          <FixtureRow match={finished} {...sides} expectedAt={at(0)} score={{ home: 3, away: 2, shootoutHome: 0, shootoutAway: 0 }} />
          <FixtureRow
            match={{ ...secondHalf, id: 2, homeTeamId: 2, awayTeamId: 3 }} home={khela} away={revengers} expectedAt={at(37)}
            score={{ home: 1, away: 1, shootoutHome: 0, shootoutAway: 0 }}
            events={[event("goal", 2, 1, "4:00"), event("goal", 3, 2, "2:00")]} elapsed={{ half: 2, ms: 300_000 }}
          />
          <FixtureRow match={match({ id: 3, homeTeamId: 4, awayTeamId: 6, plannedAt: at(105) })} home={inter} away={comeback} expectedAt={at(115)} />
          <FixtureRow match={match({ id: 4, plannedAt: at(140) })} home={np} away={revengers} expectedAt={at(140)} />
          <FixtureRow
            match={{ ...finished, id: 11, stage: "eliminator" }} home={khela} away={comeback} expectedAt={at(415)}
            score={{ home: 1, away: 1, shootoutHome: 3, shootoutAway: 4 }}
          />
          <FixtureRow
            match={match({ id: 13, stage: "final", homeTeamId: null, awayTeamId: null, plannedAt: at(505) })} home={null} away={null}
            homePlaceholder="Qualifier 1 winner" awayPlaceholder="Qualifier 2 winner" expectedAt={at(505)}
          />
        </div>
      </Section>

      <Section title="Match details">
        <Tabs
          label="Match details"
          tabs={[
            {
              id: "stats", label: "Stats",
              content: (
                <div className="flex max-w-xl flex-col gap-4">
                  <StatBar label="Possession" home={58} away={42} unit="%" />
                  <StatBar label="Shots" home={9} away={6} />
                  <StatBar label="Shots on target" home={4} away={4} />
                  <StatBar label="Red cards" home={0} away={0} />
                </div>
              ),
            },
            { id: "events", label: "Events", content: <EventList {...sides} match={finished} events={usualEvents} gambles={gambles} /> },
            {
              id: "lineups", label: "Line-ups",
              content: (
                <ul className="flex flex-col gap-3">
                  {["Arjun", "Dipto", "Subhransu Chakraborty"].map((name, i) => (
                    <li key={name} className="flex items-center gap-3">
                      <PlayerAvatar player={{ name, jerseyNo: [7, 10, 23][i] ?? 1, photoUrl: null }} />
                      {name}
                    </li>
                  ))}
                </ul>
              ),
            },
          ]}
        />
      </Section>

      <Section title="Players and teams">
        <div className="flex flex-wrap items-end gap-4">
          <PlayerAvatar size={120} player={{ name: "Dipto", jerseyNo: 10, photoUrl: null }} />
          <PlayerAvatar size={72} player={{ name: "Arjun", jerseyNo: 7, photoUrl: "/media/intro-poster.jpg" }} />
          <PlayerAvatar player={{ name: "Rick", jerseyNo: 23, photoUrl: null }} />
        </div>
        <ul className="mt-6 flex flex-col gap-3">
          {teams.map((t) => (
            <li key={t.id}><TeamName team={t} /></li>
          ))}
          <li><TeamName team={null} placeholder="1st place" /></li>
        </ul>
        <div className="mt-6 flex items-end gap-4">
          <TeamShirt team={inter} size={64} />
          <TeamShirt team={comeback} size={64} />
          <Crest size={160} />
        </div>
      </Section>

      <Section title="Scores">
        <div className="flex flex-wrap items-start gap-10">
          <ScoreDigits home={11} away={10} homeName={inter.name} awayName={gooners.name} />
          <ScoreDigits home={1} away={1} shootout={{ home: 3, away: 4 }} homeName={inter.name} awayName={gooners.name} />
          <ScoreDigits size="sm" home={0} away={3} homeName={inter.name} awayName={gooners.name} />
        </div>
      </Section>

      <Section title="Buttons"><ButtonDemos /></Section>
      <Section title="Form fields and sheet"><FormDemos /></Section>

      <Section title="Messages">
        <div className="flex max-w-2xl flex-col gap-3">
          <StatusMessage>This match has started, so your gamble is locked.</StatusMessage>
          <StatusMessage tone="success">Sealed. You can change it until kickoff.</StatusMessage>
          <StatusMessage tone="error" action={<Button variant="quiet">Try again</Button>}>
            Can&apos;t reach the server. Showing the score from 2 minutes ago.
          </StatusMessage>
          <EmptyState title="No players yet" action={<Button>Add player</Button>}>Add your first player.</EmptyState>
          <SkeletonGroup label="Loading the table" className="flex flex-col gap-2">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
          </SkeletonGroup>
        </div>
      </Section>

      <Section title="Header, signed in">
        <SiteHeader account={{ name: "Mehraj", role: "captain" }} />
      </Section>

      <Section title="Icons">
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-3 text-sm">
          {iconNames.map((name) => (
            <li key={name} className="flex items-center gap-2"><Icon name={name} size={28} />{name.replaceAll("_", " ")}</li>
          ))}
        </ul>
      </Section>
    </PageShell>
  );
}
