// @vitest-environment jsdom
import { existsSync } from "node:fs";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { players, tournamentAt } from "@/app/preview/views/sample";
import { cardPosterOf, posterOf } from "@/components/teams/posters";
import { TeamView, TeamsView } from "@/components/views";

afterEach(cleanup);

const { snapshot } = tournamentAt("12:58");
const hide = (id: number) => snapshot.teams.map((t) => (t.id === id ? { ...t, posterHidden: true } : t));

describe("team posters", () => {
  it("has a picture for every team", () => {
    for (const team of snapshot.teams) for (const { src } of [posterOf(team)!, cardPosterOf(team)!]) expect(existsSync(`public${src}`), src).toBe(true);
  });

  it("shows six cards, and only a shirt where the poster is hidden", () => {
    const { container } = render(<TeamsView teams={hide(5)} standings={snapshot.standings} />);
    expect(within(screen.getByRole("list")).getAllByRole("link")).toHaveLength(6);
    expect(container.querySelectorAll("img")).toHaveLength(5);
    expect(container.innerHTML).not.toContain("gooners");
    expect(screen.getByRole("link", { name: /Gooners FC.*captain Mehraj/ })).toBeTruthy();
  });

  it("leaves a hidden poster out of the team page", () => {
    const page = (team: (typeof snapshot.teams)[number]) => render(<TeamView team={team} players={players} data={snapshot} />);
    const shown = page(snapshot.teams[4]!);
    expect(screen.getByRole("img", { name: "Gooners FC team poster" }).getAttribute("src")).toContain("gooners");
    shown.unmount();
    const { container } = page(hide(5)[4]!);
    expect(container.innerHTML).not.toMatch(/gooners\.webp|\/posters\//);
    expect(screen.getByRole("heading", { level: 1, name: "Gooners FC" })).toBeTruthy();
  });
});
