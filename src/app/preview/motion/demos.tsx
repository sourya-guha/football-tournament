"use client";

import { useEffect, useState, type ReactNode } from "react";
import { AnimatedStandings, BracketAdvance, ChampionMoment, GambleReveal, GoalMoment, Intro, SealGamble, toGoal } from "@/components/motion";
import { Button, ScoreDigits, StandingsTable, TeamName } from "@/components/ui";
import type { StandingRow } from "@/lib/types";
import { event, standings, teams } from "../sample";

const [, khela, , inter, gooners, comeback] = teams;

const goals = {
  goal: event("goal", 4, 2, "5:48", "Dipto"),
  penalty: event("penalty_goal", 5, 2, "9:10", "Subhransu Chakraborty"),
  own: event("own_goal", 4, 1, "13:20", "Rick"),
};

/** The same table after Khela Hobe win: they climb to the top. */
const after: StandingRow[] = [
  { ...standings[2]!, position: 1, played: 4, won: 3, goalsFor: 8, goalDifference: 3, gamblePoints: 1, points: 13 },
  { ...standings[0]!, position: 2 },
  { ...standings[1]!, position: 3, gamblePoints: -1, points: 7, tieBreak: null },
  { ...standings[4]!, position: 4 },
  { ...standings[3]!, position: 5, gamblePoints: -2, points: 4 },
  { ...standings[5]!, position: 6, gamblePoints: -2, points: -2 },
];

function TableDemo() {
  const [rows, setRows] = useState(standings);
  useEffect(() => {
    const timer = setTimeout(() => setRows(after), 400);
    return () => clearTimeout(timer);
  }, []);
  return (
    <AnimatedStandings rows={rows} className="-mx-4 md:mx-0 [&>div>div]:px-4 md:[&>div>div]:px-0">
      <StandingsTable rows={rows} teams={[...teams]} />
    </AnimatedStandings>
  );
}

function BracketDemo() {
  const [through, setThrough] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setThrough(true), 400);
    return () => clearTimeout(timer);
  }, []);
  const slot = "flex min-h-12 items-center bg-cloth px-3";
  return (
    <BracketAdvance
      className="grid max-w-3xl gap-10 md:grid-cols-2"
      moves={
        through
          ? [
              { id: "final-home-4", from: "q1-home", to: "final-home", message: "Inter Mommy go through to the final." },
              { id: "q2-home-5", from: "q1-away", to: "q2-home", message: "Gooners FC go to Qualifier 2." },
            ]
          : []
      }
    >
      <div>
        <h3 className="mb-2 text-dust">Qualifier 1</h3>
        <div className={slot}><span data-bracket-place="q1-home"><TeamName team={inter} /></span></div>
        <div className={slot}><span data-bracket-place="q1-away"><TeamName team={gooners} /></span></div>
      </div>
      <div>
        <h3 className="mb-2 text-dust">Final</h3>
        <div className={slot}><span data-bracket-place="final-home"><TeamName team={through ? inter : null} placeholder="Qualifier 1 winner" /></span></div>
        <h3 className="mt-4 mb-2 text-dust">Qualifier 2</h3>
        <div className={slot}><span data-bracket-place="q2-home"><TeamName team={through ? gooners : null} placeholder="Qualifier 1 loser" /></span></div>
      </div>
    </BracketAdvance>
  );
}

const squad = ["Dipto", "Arjun", "Rick", "Bappa", "Subhransu", "Sayan", "Joy", "Neel"].map((name, i) => ({
  id: name, name, jerseyNo: i + 2, photoUrl: null,
}));

/** Nothing plays until asked, so each moment can be watched from its first frame. */
function Demo({ id, title, buttons, children }: { id: string; title: string; buttons: Record<string, string>; children: (choice: string, run: number) => ReactNode }) {
  const [state, setState] = useState<{ choice: string; run: number } | null>(null);
  return (
    <section data-demo={id} className="mt-16 first:mt-0">
      <h2 className="mb-4 font-display text-xl font-semibold">{title}</h2>
      <div className="mb-6 flex flex-wrap gap-3">
        {Object.entries(buttons).map(([choice, label]) => (
          <Button key={choice} variant="quiet" data-play={`${id}-${choice}`} onClick={() => setState((s) => ({ choice, run: (s?.run ?? 0) + 1 }))}>
            {label}
          </Button>
        ))}
      </div>
      {state && <div key={state.run}>{children(state.choice, state.run)}</div>}
    </section>
  );
}

export function MotionDemos() {
  return (
    <>
      <Demo id="reveal" title="Gamble opening" buttons={{ two: "Both captains", one: "One captain", tap: "Wait for a tap" }}>
        {(choice) => (
          <GambleReveal
            autoPlay={choice !== "tap"}
            gambles={[
              { id: "a", team: inter, pick: "win" as const },
              { id: "b", team: choice === "two" ? gooners : khela, pick: "loss" as const },
            ].slice(choice === "one" ? 1 : 0)}
          />
        )}
      </Demo>
      <Demo id="seal" title="Captain seals a gamble" buttons={{ win: "We win", loss: "We lose" }}>
        {(choice) => <SealGamble team={gooners} pick={choice as "win" | "loss"} />}
      </Demo>
      <Demo id="goal" title="Goal" buttons={{ goal: "Goal", penalty: "Penalty", own: "Own goal" }}>
        {(choice) => (
          <GoalMoment goal={toGoal(goals[choice as keyof typeof goals], inter, gooners, 780)} className="mb-20 flex justify-center">
            <ScoreDigits size="hero" home={2} away={choice === "goal" ? 1 : 10} homeName={inter.name} awayName={gooners.name} />
          </GoalMoment>
        )}
      </Demo>
      <Demo id="table" title="Table change" buttons={{ go: "Change the table" }}>{() => <TableDemo />}</Demo>
      <Demo id="bracket" title="Qualification" buttons={{ go: "Send them through" }}>{() => <BracketDemo />}</Demo>
      <Demo id="champion" title="Champions" buttons={{ squad: "With squad", plain: "Name only", later: "Opened later" }}>
        {(choice) => <ChampionMoment team={choice === "plain" ? comeback : khela} players={choice === "plain" ? [] : squad} play={choice !== "later"} />}
      </Demo>
      <Demo id="intro" title="Intro" buttons={{ video: "Play the intro", still: "Slow connection" }}>
        {(choice) => <Intro force={choice as "video" | "still"} />}
      </Demo>
    </>
  );
}
