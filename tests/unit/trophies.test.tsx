// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Box3, Mesh, Vector3 } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MEDAL } from "@/components/awards/kinds";
import { TrophyCard } from "@/components/awards/trophy-card";
import { build } from "@/components/trophies/models";
import { findTrophy } from "@/components/trophies/order";
import { TrophyStage } from "@/components/trophies/trophy-stage";
import { MOST_TIP, Pace, Turn } from "@/components/trophies/turn";
import * as viewer from "@/components/trophies/viewer";
import type { AwardKind } from "@/lib/types";

const KINDS: AwardKind[] = ["winner", "runner-up", "mvp", "golden-boot", "golden-glove", "playmaker", "defender", "motm"];

beforeEach(() => {
  // jsdom can't draw, and says so loudly.
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("the addresses", () => {
  it("go round all eight in order, and nothing else is one", () => {
    let kind: AwardKind = "winner";
    const seen = KINDS.map(() => {
      const { info, next } = findTrophy(kind)!;
      expect(findTrophy(next.kind)!.previous).toBe(info);
      kind = next.kind;
      return info.kind;
    });
    expect(seen).toEqual(KINDS);
    expect(kind).toBe("winner");
    for (const wrong of ["", "cup", "Winner", "toString", "latest"]) expect(findTrophy(wrong)).toBeUndefined();
  });
});

describe("turning a trophy", () => {
  const START = { x: 0.1, y: -0.3 };
  const run = (turn: Turn, steps: number) => {
    for (let i = 0; i < steps; i++) turn.step(1);
  };

  it("turns by itself until touched, and then never again", () => {
    const turn = new Turn(START, false);
    run(turn, 100);
    expect(turn.y).toBeCloseTo(START.y + 0.6);
    turn.grab();
    turn.release(false);
    const { y } = turn;
    expect(turn.moving).toBe(false);
    run(turn, 100);
    expect(turn.y).toBe(y);
  });

  it("follows a drag any way, but stops before going upside down", () => {
    const turn = new Turn(START, false);
    turn.grab();
    turn.drag(100, 50);
    expect(turn.y).toBeGreaterThan(START.y);
    expect(turn.x).toBeGreaterThan(START.x);
    turn.drag(0, 5000);
    expect(turn.x).toBe(MOST_TIP);
    turn.drag(0, -9000);
    expect(turn.x).toBe(-MOST_TIP);
    turn.release(true);
    run(turn, 200);
    expect(turn.x).toBe(-MOST_TIP);
    for (let i = 0; i < 50; i++) turn.key("ArrowDown");
    expect(turn.x).toBe(MOST_TIP);
    expect(MOST_TIP).toBeLessThan(Math.PI / 2);
  });

  it("carries on for a moment when flung, then rests", () => {
    const turn = new Turn(START, false);
    turn.grab();
    turn.drag(30, 0);
    turn.release(true);
    const { y } = turn;
    run(turn, 300);
    expect(turn.y).toBeGreaterThan(y);
    expect(turn.moving).toBe(false);
  });

  it("goes back the short way after many turns", () => {
    const turn = new Turn(START, false);
    turn.grab();
    turn.drag(5000, 80);
    turn.release(false);
    turn.home();
    expect(Math.abs(turn.y - START.y)).toBeLessThanOrEqual(Math.PI + 1e-9);
    run(turn, 200);
    expect(turn.y).toBeCloseTo(START.y, 2);
    expect(turn.x).toBeCloseTo(START.x, 2);
    expect(turn.moving).toBe(false);
  });

  it("knows the arrow keys and Home, and leaves other keys alone", () => {
    const turn = new Turn(START, false);
    expect(turn.key("Tab")).toBe(false);
    expect(turn.key("toString")).toBe(false);
    expect(turn.moving).toBe(true); // still turning by itself
    expect(turn.key("ArrowRight")).toBe(true);
    expect(turn.y).toBeCloseTo(START.y + 0.2);
    expect(turn.key("Home")).toBe(true);
  });

  it("with reduced motion moves only while it is dragged", () => {
    const turn = new Turn(START, true);
    expect(turn.moving).toBe(false);
    turn.grab();
    turn.drag(40, 0);
    turn.release(true);
    expect(turn.y).toBeCloseTo(START.y + 0.36);
    expect(turn.moving).toBe(false);
    turn.home();
    expect(turn).toMatchObject(START);
    expect(turn.moving).toBe(false);
  });

  it("stops turning by itself on a tired device, but still follows a finger", () => {
    const turn = new Turn(START, false);
    turn.tired = true;
    expect(turn.moving).toBe(false);
    turn.grab();
    expect(turn.moving).toBe(true);
  });

  it("calls a device slow after 20 slow frames, but not at 30 frames a second", () => {
    const slowIn = (dt: number) => {
      const pace = new Pace();
      return Array.from({ length: 40 }, () => pace.slow(dt)).filter(Boolean).length;
    };
    expect([slowIn(1), slowIn(2), slowIn(3)]).toEqual([0, 0, 2]);
  });
});

describe("the models", () => {
  it.each(KINDS)("%s is whole, centred and fits the picture at any angle", (kind) => {
    const { model, start } = build(kind);
    let corners = 0;
    model.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const { position, normal } = o.geometry.attributes;
      corners += position.count;
      expect(Array.from(position.array as Float32Array).every(Number.isFinite)).toBe(true);
      expect(normal.count).toBe(position.count);
    });
    expect(corners).toBeGreaterThan(5000);
    const box = new Box3().setFromObject(model);
    const size = box.getSize(new Vector3());
    expect((box.min.y + box.max.y) / 2).toBeCloseTo(0, 5);
    expect(size.y).toBeLessThanOrEqual(10.7001);
    expect(Math.max(-box.min.x, box.max.x)).toBeLessThanOrEqual(4.1001);
    expect(Math.abs(start.x)).toBeLessThan(MOST_TIP);
  });
});

describe("the page", () => {
  const stage = () => screen.getByTestId("trophy-stage");

  it("keeps the picture, without an error, when the device has no 3D", async () => {
    const complain = vi.spyOn(console, "error");
    render(<TrophyStage info={MEDAL}><h1>Medal</h1></TrophyStage>);
    expect(screen.getByRole("img", { name: "Man of the Match trophy" })).toBeTruthy();
    await vi.waitFor(() => expect(stage().dataset.shown).toBe("picture"));
    expect(stage().querySelector("canvas")).toBeNull();
    expect(complain).not.toHaveBeenCalled();
  });

  it("goes back to the picture when the graphics are lost, and frees everything on leaving", async () => {
    const remove = vi.fn();
    let lose = () => {};
    vi.spyOn(viewer, "mountTrophy").mockImplementation((_box, _kind, _name, onLost) => {
      lose = onLost;
      return remove;
    });
    const { unmount } = render(<TrophyStage info={MEDAL}><h1>Medal</h1></TrophyStage>);
    await vi.waitFor(() => expect(stage().dataset.shown).toBe("3d"));
    act(() => lose());
    expect(stage().dataset.shown).toBe("picture");
    unmount();
    expect(remove).toHaveBeenCalledOnce();
  });
});

describe("a trophy card", () => {
  it("leads to its trophy, has the heading level it is given, and keeps buttons outside the link", () => {
    render(<TrophyCard info={MEDAL} award={undefined} fresh={false} heading="h3"><button>Choose</button></TrophyCard>);
    const link = screen.getByRole("link", { name: /Open in 3D/ });
    expect(link.getAttribute("href")).toBe("/awards/motm");
    expect(link.contains(screen.getByRole("heading", { level: 3 }))).toBe(true);
    expect(link.contains(screen.getByRole("button"))).toBe(false);
    // A drag that ends on the card, then a real click.
    fireEvent.pointerDown(link, { clientX: 10, clientY: 10 });
    expect(fireEvent.click(link, { detail: 1, clientX: 40, clientY: 10 })).toBe(false);
  });
});
