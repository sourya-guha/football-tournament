// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { players, tournamentAt } from "@/app/preview/views/sample";
import { BracketView, LeadersView, LiveView, MatchAwards, MatchView, MatchesView, PlayerView, TableView, TeamView, TeamsView, chooseHomeState, expectedAt, sidesOf } from "@/components/views";
import { ageText, countdownParts, dayItems, knockoutSlots, ordinal, outcomeFor, winnerOf } from "@/components/views/helpers";
import { pitchLines } from "@/components/views/pitch-lines";
import { playerStats } from "@/lib/tournament/stats";
import type { LiveSnapshot } from "@/lib/types";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const stateAt = (now: string, opts?: Parameters<typeof tournamentAt>[1]) => {
  const { snapshot } = tournamentAt(now, opts);
  return chooseHomeState(snapshot, Date.parse(snapshot.serverNow));
};
const eve = { day: "2026-12-31T20:00:00+05:30" };

describe("chooseHomeState", () => {
  it("counts down until the first kickoff, even once it is overdue", () => {
    expect(stateAt("", eve)).toMatchObject({ kind: "before", next: { id: 1 } });
    const { snapshot } = tournamentAt("", eve);
    expect(chooseHomeState(snapshot, Date.parse("2027-01-01T09:33:00+05:30")).kind).toBe("before");
  });

  it("keeps counting down when a walkover is declared before the day begins", () => {
    const { snapshot } = tournamentAt("", eve);
    snapshot.matches = snapshot.matches.map((m) => (m.id === 1 ? { ...m, status: "finished", walkoverWinnerId: 4, finishedAt: snapshot.serverNow } : m));
    expect(chooseHomeState(snapshot, Date.parse(snapshot.serverNow))).toMatchObject({ kind: "before", next: { id: 2 } });
    expect(chooseHomeState(snapshot, Date.parse("2027-01-01T09:40:00+05:30"))).toMatchObject({ kind: "between", last: { id: 1 } });
  });

  it.each([["09:40", "first_half"], ["09:45", "half_time"], ["09:55", "second_half"]])("shows the live match at %s", (now, status) => {
    expect(stateAt(now)).toMatchObject({ kind: "live", match: { id: 1, status }, next: { id: 2 } });
  });

  it("treats a shootout as live", () => {
    expect(stateAt("17:25")).toMatchObject({ kind: "live", match: { id: 11, status: "penalties" } });
  });

  it("shows the last result and the next match in between", () => {
    expect(stateAt("10:03")).toMatchObject({ kind: "between", last: { id: 1 }, next: { id: 2 } });
  });

  it("names lunch and the break, but not the short gap before Qualifier 2", () => {
    expect(stateAt("13:40")).toMatchObject({ kind: "break", label: "Lunch", last: { id: 7 }, next: { id: 8 } });
    expect(stateAt("15:36")).toMatchObject({ kind: "break", label: "Break", next: { id: 10 } });
    expect(stateAt("17:31")).toMatchObject({ kind: "between", last: { id: 11 }, next: { id: 12 } });
  });

  it("ends with the champion, including one decided on penalties", () => {
    expect(stateAt("19:30")).toMatchObject({ kind: "finished", final: { id: 13 }, championId: 4 });
  });

  it("copes with no fixtures", () => {
    const { snapshot } = tournamentAt("", eve);
    expect(chooseHomeState({ ...snapshot, matches: [], schedule: [] }, 0)).toEqual({ kind: "empty" });
  });
});

describe("helpers", () => {
  const { snapshot } = tournamentAt("19:30");
  const match = (id: number) => snapshot.matches.find((m) => m.id === id)!;

  it("decides winners by goals, walkover and shootout", () => {
    expect(winnerOf(match(1), snapshot.scores[1])).toBe(4);
    expect(winnerOf(match(3), snapshot.scores[3])).toBeNull();
    expect(winnerOf(match(4), snapshot.scores[4])).toBe(3);
    expect(winnerOf(match(11), snapshot.scores[11])).toBe(5);
    expect(outcomeFor(6, match(11), snapshot.scores[11])).toBe("L");
  });

  it("fills later knockout places from results before the admins confirm them", () => {
    const open = snapshot.matches.map((m) => (m.id >= 12 ? { ...m, status: "scheduled" as const, homeTeamId: null, awayTeamId: null } : m));
    const [, , q2, final] = knockoutSlots(open, snapshot.scores);
    expect(q2).toMatchObject({ homeTeamId: 2, awayTeamId: 5 });
    expect(final).toMatchObject({ homeTeamId: 4, awayTeamId: null, awayLabel: "Winner of Qualifier 2" });
  });

  it("puts lunch and the break in the day", () => {
    const breaks = dayItems(snapshot.matches, snapshot.schedule).flatMap((i) => (i.kind === "break" ? [[i.label, i.startsAt]] : []));
    expect(breaks).toEqual([["Lunch", "2027-01-01T08:05:00.000Z"], ["Break", "2027-01-01T10:00:00.000Z"]]);
  });

  it("words numbers and ages", () => {
    expect([1, 2, 3, 4, 11, 12, 21].map(ordinal)).toEqual(["1st", "2nd", "3rd", "4th", "11th", "12th", "21st"]);
    expect([20_000, 60_000, 150_000, 7_200_000].map(ageText)).toEqual(["less than a minute ago", "1 minute ago", "2 minutes ago", "2 hours ago"]);
    expect(countdownParts(90_061_000)).toEqual({ days: 1, hours: 1, minutes: 1, seconds: 1 });
  });

  it("stands every starter on the pitch, keeper first", () => {
    const squad = players.filter((p) => p.teamId === 3).map((player) => ({ player, isKeeper: player.jerseyNo === 1 }));
    const lines = pitchLines(squad);
    expect(lines[0]?.map((p) => p.jerseyNo)).toEqual([1]);
    expect(lines.flat()).toHaveLength(squad.length);
    const five = squad.map((s) => ({ player: { ...s.player, position: "DEF" as const }, isKeeper: false }));
    expect(Math.max(...pitchLines(five).map((l) => l.length))).toBeLessThanOrEqual(4);
  });
});

const matchView = (now: string, id: number, over: Partial<Parameters<typeof MatchView>[0]> = {}) => {
  const { snapshot, events, lineups } = tournamentAt(now);
  const match = snapshot.matches.find((m) => m.id === id)!;
  return (
    <MatchView
      match={match} {...sidesOf(match, snapshot)} expectedAt={expectedAt(match, snapshot.schedule)} events={events} lineups={lineups}
      players={players} gambles={snapshot.openedGambles} serverNow={snapshot.serverNow} {...over}
    />
  );
};

describe("LiveView", () => {
  it("ticks from the server's time, hidden from screen readers", () => {
    vi.useFakeTimers({ now: Date.parse("2030-05-05T00:00:00Z") });
    render(<LiveView snapshot={tournamentAt("09:39").snapshot} />);
    const clock = screen.getByTestId("match-clock");
    expect(clock.textContent).toBe("09:00");
    expect(clock.getAttribute("aria-hidden")).toBe("true");
    act(() => void vi.advanceTimersByTime(3100));
    expect(clock.textContent).toBe("09:03");
    expect(screen.getAllByRole("status")[0]?.textContent).toBe("First half. Inter Mommy 1, Gooners FC 1.");
  });

  it("says how old the score is when the server can't be reached", () => {
    vi.useFakeTimers({ now: Date.parse("2027-01-01T09:56:10+05:30") });
    render(<LiveView snapshot={tournamentAt("09:54").snapshot} offsetMs={0} stale />);
    act(() => void vi.advanceTimersByTime(10));
    expect(screen.getByText("Can't reach the server. Showing the score from 2 minutes ago.")).toBeTruthy();
  });

  it("puts the animation slots in place", () => {
    render(<LiveView snapshot={tournamentAt("09:45").snapshot} goals={{ goal: { id: "g", side: "home", headline: "Goal!", detail: "Dipto, 3'", spoken: "Goal for Inter Mommy." }, onDone() {} }} gambleReveal={<i>reveal</i>} />);
    expect(screen.getByText("Goal!").closest("[data-scoreboard='1']")).toBeTruthy();
    expect(screen.getByText("reveal")).toBeTruthy();
  });

  it("puts the table straight after the live score, and everything else below it", () => {
    render(<LiveView snapshot={tournamentAt("09:39").snapshot} />);
    const table = screen.getByRole("table", { name: "Points table" });
    const before = (el: Element) => Boolean(el.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(before(screen.getByTestId("rail"))).toBe(true);
    for (const below of [screen.getByRole("navigation", { name: "Match details" }), screen.getByRole("list", { name: "Scorers for Inter Mommy" }), screen.getByText("Next")]) {
      expect(before(below)).toBe(false);
    }
  });

  it("keeps the same table on the page when the whistle ends a match, so its rows can move", () => {
    const { rerender } = render(<LiveView snapshot={tournamentAt("09:55").snapshot} />);
    const table = screen.getByRole("table", { name: "Points table" });
    rerender(<LiveView snapshot={tournamentAt("10:03").snapshot} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Full time");
    expect(screen.getByRole("table", { name: "Points table" })).toBe(table);
  });

  it("keeps the table under the headline, and the same moving row, in every state", () => {
    const { rerender, container } = render(<LiveView snapshot={tournamentAt("", eve).snapshot} />);
    const track = () => screen.getByTestId("parade").firstElementChild;
    const [table, row] = [screen.getByRole("table", { name: "Points table" }), track()];
    for (const now of ["09:39", "10:03", "13:40", "17:25", "19:30"]) {
      rerender(<LiveView snapshot={tournamentAt(now).snapshot} />);
      expect(screen.getByRole("table", { name: "Points table" }), now).toBe(table);
      expect(track(), now).toBe(row);
      const parts = [container.querySelector("h1")!, table, screen.getByTestId("parade")];
      for (let i = 1; i < parts.length; i++) expect(parts[i - 1]!.compareDocumentPosition(parts[i]!) & Node.DOCUMENT_POSITION_FOLLOWING, now).toBeTruthy();
    }
  });

  it("names the champion", () => {
    render(<LiveView snapshot={tournamentAt("19:30").snapshot} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Inter Mommy");
  });
});

describe("gamble secrecy", () => {
  const bodies = (snapshot: LiveSnapshot) => {
    const { events, lineups } = tournamentAt("09:39");
    const gamblesOf = (ui: React.ReactElement) => {
      const { container, unmount } = render(ui);
      const text = container.textContent ?? "";
      unmount();
      return text;
    };
    return [
      gamblesOf(<MatchView match={snapshot.matches[0]!} {...sidesOf(snapshot.matches[0]!, snapshot)} expectedAt="2027-01-01T04:00:00Z" events={events} lineups={lineups} players={players} gambles={snapshot.openedGambles} serverNow={snapshot.serverNow} />),
      gamblesOf(<TeamView team={snapshot.teams[3]!} players={players} data={snapshot} />),
      gamblesOf(<MatchesView snapshot={snapshot} />),
      gamblesOf(<TeamsView {...snapshot} />),
    ];
  };

  it("mentions no gamble until one is opened", () => {
    const { snapshot } = tournamentAt("09:39");
    expect(snapshot.openedGambles).toEqual([]);
    for (const text of bodies(snapshot)) expect(text).not.toMatch(/gambl|sealed|opened/i);
  });

  it("shows an opened one", () => {
    const { snapshot } = tournamentAt("09:45");
    expect(bodies(snapshot)[1]).toContain("Dipto gambled on a win in Match 1");
  });
});

describe("the other views", () => {
  it("shows shifted times, breaks and placeholders in the day", () => {
    render(<MatchesView snapshot={tournamentAt("10:44", { late: 7 }).snapshot} />);
    expect(screen.getByText(/Match 4, was 11:15/)).toBeTruthy();
    expect(screen.getByText("Lunch") && screen.getByText("45 minutes")).toBeTruthy();
    expect(screen.getAllByText("1st place").length).toBeGreaterThan(0);
  });

  it("marks each knockout place for the qualification animation", () => {
    const { container } = render(<BracketView {...tournamentAt("17:31").snapshot} />);
    expect(container.querySelector("[data-bracket-place='13-home']")?.textContent).toBe("Inter Mommy");
    expect(container.querySelector("[data-bracket-place='13-away']")?.textContent).toBe("Winner of Qualifier 2");
  });

  it("paints a decided place in the team's colour, and only the Final's empty places gold", () => {
    const { container } = render(<BracketView {...tournamentAt("17:31").snapshot} />);
    const colour = (place: string) => container.querySelector<HTMLElement>(`[data-bracket-place='${place}']`)!.style.getPropertyValue("--team").toLowerCase();
    expect(colour("13-away")).toBe("#f5b82e");
    expect(colour("13-home")).toBe("#ffffff");
    cleanup();
    const before = render(<BracketView {...tournamentAt("", eve).snapshot} />).container;
    expect(before.querySelector<HTMLElement>("[data-bracket-place='12-home']")!.style.getPropertyValue("--team")).toBe("#0d2659");
    expect(before.querySelectorAll("[data-empty]")).toHaveLength(8);
  });

  it("names the winner of the cup under the Final", () => {
    render(<BracketView {...tournamentAt("19:30").snapshot} />);
    expect(screen.getByText("Inter Mommy won the cup.")).toBeTruthy();
  });

  it("shows Man of the Match only after full time, and only this match's", () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 503 })));
    const award = (matchId: number, winner: string) => ({ id: `award/${matchId}`, kind: "motm" as const, matchId, winner, detail: "Inter Mommy" });
    const page = (now: string, id: number, awards = [award(1, "Dipto"), award(2, "Akash")]) => (
      <MatchAwards initial={{ madeAt: "2027-01-01T04:00:00.000Z", awards, matches: [] }}>{matchView(now, id)}</MatchAwards>
    );
    render(page("09:55", 1));
    expect(screen.queryByText("Man of the Match")).toBeNull();
    cleanup();
    render(page("10:03", 1));
    const medal = screen.getByRole("region", { name: "Man of the Match" });
    expect(medal.textContent).toContain("Dipto");
    expect(medal.textContent).not.toContain("Akash");
    cleanup();
    render(page("10:03", 1, []));
    expect(screen.getByText("To be announced")).toBeTruthy();
    cleanup();
    render(page("12:58", 4, [])); // a walkover
    expect(screen.queryByText("Man of the Match")).toBeNull();
    vi.unstubAllGlobals();
  });

  it("puts events first, then line-ups and stats", () => {
    render(matchView("10:03", 1));
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Events", "Line-ups", "Stats", "Players"]);
    expect(screen.getByRole("tab", { selected: true }).textContent).toBe("Events");
  });

  it("explains a walkover instead of showing empty stats", () => {
    render(matchView("12:58", 4));
    expect(screen.getByText(/Revengers FC were awarded this match/)).toBeTruthy();
    expect(screen.queryByRole("tablist")).toBeNull();
  });

  it("lists a shootout kick by kick", () => {
    render(matchView("19:30", 13));
    expect(screen.getAllByRole("img", { name: "Tanmoy missed" })).toHaveLength(1);
    expect(screen.getAllByRole("img", { name: / (scored|missed)$/ })).toHaveLength(10);
  });

  it("opens the tab from the link and manages without one side's squad", () => {
    render(matchView("12:58", 6, { tab: "players" }));
    expect(screen.getByRole("tab", { selected: true }).textContent).toBe("Players");
    const table = screen.getByRole("table", { name: "Inter Mommy player stats" });
    expect(within(table).getByText("Anirban Mukhopadhyay-Banerjee")).toBeTruthy();
    expect(screen.getByText("No line-up recorded for NP Oh Yeah FC.")).toBeTruthy();
  });

  it("has plain words for every empty page", () => {
    const { snapshot, events, lineups } = tournamentAt("", eve);
    const none: LiveSnapshot = { ...snapshot, teams: [], matches: [], schedule: [], standings: [] };
    render(
      <>
        <LiveView snapshot={none} /><TableView snapshot={none} /><TeamsView {...none} />
        <TeamView team={snapshot.teams[0]!} players={[]} data={snapshot} />
        <LeadersView stats={[]} players={players} teams={snapshot.teams} />
        <PlayerView player={players[0]!} teams={snapshot.teams} matches={snapshot.matches} events={events} lineups={lineups} serverNow={snapshot.serverNow} />
        {matchView("09:00", 1)}
      </>,
    );
    for (const text of ["No matches yet", "No table yet", "No teams yet", "No players yet", "No leaders yet", /Hasn't played yet/, "Line-ups aren't in yet"]) {
      expect(screen.getByText(text)).toBeTruthy();
    }
  });

  it("gives players level on goals the same rank, and lists a player's assists", () => {
    const { events, lineups, snapshot } = tournamentAt("09:40");
    const stats = playerStats(events, snapshot.matches, lineups, Date.parse(snapshot.serverNow));
    render(<LeadersView stats={stats} players={players} teams={snapshot.teams} />);
    expect(screen.getByRole("link", { name: /Mehraj/ }).textContent).toMatch(/^Rank 1Mehraj/);
    cleanup();
    render(<PlayerView player={players.find((p) => p.id === "p4-10")!} teams={snapshot.teams} matches={snapshot.matches} events={events} lineups={lineups} serverNow={snapshot.serverNow} />);
    expect(screen.getByText("Assist")).toBeTruthy();
  });
});
