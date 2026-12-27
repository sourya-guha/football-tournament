// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MatchRail } from "@/components/rail";
import { Button, Field, HoldButton, Input, StandingsTable, Tabs, ToastProvider, eventMinute, formatKickoff, teamInitials, tieBreakNotes, useToast } from "@/components/ui";
import { crowdedEvents, event, match, standings, teams } from "@/app/preview/sample";

afterEach(cleanup);

describe("HoldButton", () => {
  const setup = (props = {}) => {
    const onConfirm = vi.fn();
    render(<HoldButton confirmText="Start the match?" onConfirm={onConfirm} {...props}>Start match</HoldButton>);
    return { onConfirm, button: screen.getByRole("button", { name: "Start match" }) };
  };
  const down = (el: Element) => fireEvent.pointerDown(el, { button: 0, isPrimary: true });

  describe("held", () => {
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());

    it("confirms after a full second, once", () => {
      const { onConfirm, button } = setup();
      down(button);
      expect(screen.getByTestId("hold-progress").style.transform).toBe("scaleX(1)");
      act(() => void vi.advanceTimersByTime(999));
      expect(onConfirm).not.toHaveBeenCalled();
      act(() => void vi.advanceTimersByTime(1));
      fireEvent.pointerUp(button);
      fireEvent.click(button, { detail: 1 });
      act(() => void vi.advanceTimersByTime(5000));
      expect(onConfirm).toHaveBeenCalledOnce();
      expect(screen.queryByText("Start the match?")).toBeNull();
    });

    it("counts a long press even when the page was too busy to run its timer", () => {
      const { onConfirm, button } = setup();
      const at = (type: string, timeStamp: number) => {
        const e = new MouseEvent(type, { bubbles: true, button: 0 });
        Object.defineProperties(e, { timeStamp: { value: timeStamp }, isPrimary: { value: true } });
        fireEvent(button, e);
      };
      at("pointerdown", 100);
      at("pointerup", 1150); // no timer has run
      act(() => void vi.advanceTimersByTime(5000));
      expect(onConfirm).toHaveBeenCalledOnce();
    });

    it("does nothing when let go early, and says why", () => {
      const { onConfirm, button } = setup();
      down(button);
      act(() => void vi.advanceTimersByTime(600));
      fireEvent.pointerUp(button);
      act(() => void vi.advanceTimersByTime(5000));
      expect(onConfirm).not.toHaveBeenCalled();
      expect(screen.getByText("Keep holding until the bar fills")).toBeTruthy();
    });

    it("cannot be held while loading", () => {
      const { onConfirm, button } = setup({ loading: true });
      down(button);
      act(() => void vi.advanceTimersByTime(2000));
      expect(onConfirm).not.toHaveBeenCalled();
    });
  });

  it("asks keyboard users to confirm", async () => {
    const user = userEvent.setup();
    const { onConfirm } = setup();
    await user.tab();
    await user.keyboard("{Enter}");
    expect(onConfirm).not.toHaveBeenCalled();
    const group = screen.getByRole("group", { name: "Start the match?" });
    expect(document.activeElement).toBe(within(group).getByRole("button", { name: "Start match" }));

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("group")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Start match" }));

    await user.keyboard(" ");
    await user.keyboard("{Enter}");
    expect(onConfirm).toHaveBeenCalledOnce();
  });
});

describe("StandingsTable", () => {
  it("opens one row at a time with the remaining columns", async () => {
    const user = userEvent.setup();
    render(<StandingsTable rows={standings} teams={[...teams]} />);
    const inter = screen.getByRole("button", { name: "Inter Mommy" });
    const gooners = screen.getByRole("button", { name: "Gooners" });
    expect(inter.getAttribute("aria-expanded")).toBe("false");

    await user.click(inter);
    expect(inter.getAttribute("aria-expanded")).toBe("true");
    const detail = document.getElementById(inter.getAttribute("aria-controls")!)!;
    expect(within(detail).getAllByRole("definition").map((d) => d.textContent)).toEqual(["2", "1", "0", "7", "3"]);

    await user.click(gooners);
    expect(inter.getAttribute("aria-expanded")).toBe("false");
    gooners.focus();
    await user.keyboard("{Enter}");
    expect(gooners.getAttribute("aria-expanded")).toBe("false");
  });

  it("draws the gold line above fifth place only", () => {
    render(<StandingsTable rows={standings} teams={[...teams]} />);
    const lined = [...document.querySelectorAll("tr[data-team-id]")].map((r) => r.className.includes("border-gold"));
    expect(lined).toEqual([false, false, false, false, true, false]);
  });

  it("explains tie-breaks, but not before anyone has played", () => {
    const name = (id: number) => teams.find((t) => t.id === id)!.name;
    expect(tieBreakNotes(standings, name)).toEqual(["Gooners FC are ahead of Khela Hobe Syndicate on goal difference."]);
    expect(tieBreakNotes(standings.map((r) => ({ ...r, played: 0, tieBreak: "unresolved" })), name)).toEqual([]);
    // One note for a whole tie, not one per pair.
    const level = standings.map((r, i) => ({ ...r, played: 3, tieBreak: i < 2 ? ("unresolved" as const) : null }));
    expect(tieBreakNotes(level, name)).toHaveLength(1);
  });
});

describe("MatchRail", () => {
  it("lists every event in words and hides the drawing from screen readers", () => {
    render(<MatchRail match={match({ status: "finished" })} home={teams[3]} away={teams[4]} events={[...crowdedEvents, event("save", 5, 1, "4:00", "Joy")]} elapsed={null} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(crowdedEvents.length + 1);
    expect(screen.getByTestId("rail").getAttribute("aria-hidden")).toBe("true");
    expect(screen.getAllByTestId("rail-chip")).toHaveLength(crowdedEvents.length);
  });

  it("describes the line version", () => {
    render(<MatchRail size="line" match={match({ status: "first_half" })} home={teams[3]} away={teams[4]} events={[]} elapsed={{ half: 1, ms: 390_000 }} />);
    expect(screen.getByRole("img", { name: "Match 1, Inter Mommy v Gooners FC: 25% played" })).toBeTruthy();
  });
});

describe("small pieces", () => {
  it("formats minutes, kickoffs and initials", () => {
    expect(eventMinute(event("goal", 4, 1, "0:00"), 780)).toBe("1'");
    expect(eventMinute(event("goal", 4, 1, "13:00"), 780)).toBe("13+1'");
    expect(eventMinute(event("goal", 4, 2, "0:10"), 780)).toBe("14'");
    expect(eventMinute(event("goal", 4, 2, "14:59"), 780)).toBe("26+2'");
    expect(formatKickoff("2027-01-01T04:00:00Z")).toBe("9:30");
    expect(formatKickoff("2027-01-01T07:30:00Z")).toBe("1:00");
    expect(teams.map(teamInitials)).toEqual(["NP", "KH", "Re", "IM", "Go", "C11"]);
  });

  it("ignores presses while a button is loading", () => {
    const onClick = vi.fn();
    render(<Button loading onClick={onClick}>Saving</Button>);
    fireEvent.click(screen.getByRole("button", { name: "Saving" }));
    expect(onClick).not.toHaveBeenCalled();
  });

  it("ties label, hint and error to the input", () => {
    render(<Field label="Jersey number" hint="1 to 99" error="Taken">{(p) => <Input {...p} />}</Field>);
    const input = screen.getByLabelText("Jersey number");
    const described = input.getAttribute("aria-describedby")!.split(" ").map((i) => document.getElementById(i)?.textContent);
    expect(described).toEqual(["1 to 99", "Taken"]);
    expect(input.getAttribute("aria-invalid")).toBe("true");
  });

  it("moves between tabs with arrow keys", async () => {
    const user = userEvent.setup();
    render(<Tabs label="Match" tabs={[{ id: "a", label: "Stats", content: "S" }, { id: "b", label: "Events", content: "E" }]} />);
    await user.tab();
    await user.keyboard("{ArrowLeft}");
    expect(screen.getByRole("tab", { selected: true }).textContent).toBe("Events");
    expect(screen.getByRole("tabpanel").textContent).toBe("E");
  });

  it("clears ordinary toasts but keeps errors", () => {
    vi.useFakeTimers();
    function Demo() {
      const toast = useToast();
      return <button onClick={() => { toast("Saved", "success"); toast("Not saved", "error"); }}>Go</button>;
    }
    render(<ToastProvider><Demo /></ToastProvider>);
    fireEvent.click(screen.getByText("Go"));
    act(() => void vi.advanceTimersByTime(10_000));
    expect(screen.queryByText("Saved")).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("Not saved");
    vi.useRealTimers();
  });
});
