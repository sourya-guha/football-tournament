// @vitest-environment jsdom
import { expect, it } from "vitest";
import { parseTime } from "@/components/console/event-form";
import { lineupInput, missingFrom, movePlayer, placesFrom } from "@/components/console/lineup";
import { PAD_EVENTS, PLAYER_KEYS, POSSESSION_KEY, readShortcut, TEAM_KEYS } from "@/components/console/shortcuts";
import type { LineupEntry, Player } from "@/lib/types";

const press = (key: string, over: Partial<KeyboardEvent> = {}) =>
  readShortcut({ key, ctrlKey: false, metaKey: false, altKey: false, repeat: false, target: document.body, ...over });

it("gives every key one meaning", () => {
  const keys = [...PAD_EVENTS.map((e) => e.key), ...PLAYER_KEYS, POSSESSION_KEY, TEAM_KEYS.home, TEAM_KEYS.away];
  expect(new Set(keys).size).toBe(keys.length);
});

it("reads shortcuts", () => {
  expect(press("g")).toEqual({ kind: "event", type: "goal" });
  expect(press("X")).toEqual({ kind: "event", type: "sub" });
  expect(press("k")).toEqual({ kind: "event", type: "keeper" });
  expect(press("=")).toEqual({ kind: "player", index: 11 });
  expect(press("q")).toEqual({ kind: "team", side: "home" });
  expect(press("Escape")).toEqual({ kind: "cancel" });
  expect(press("z", { ctrlKey: true })).toEqual({ kind: "undo" });
  expect(press("z")).toBeNull();
});

it("ignores browser shortcuts, held keys and typing", () => {
  expect(press("r", { ctrlKey: true })).toBeNull();
  expect(press("g", { repeat: true })).toBeNull();
  for (const tag of ["input", "textarea", "select"]) {
    const field = document.createElement(tag);
    expect(press("g", { target: field })).toBeNull();
    expect(press("z", { target: field, ctrlKey: true })).toBeNull();
  }
});

it("reads times", () => {
  expect(parseTime("7:05")).toBe(425_000);
  expect(parseTime(" 13 ")).toBe(780_000);
  expect(parseTime("7:75")).toBeNull();
  expect(parseTime("")).toBeNull();
});

const squad = Array.from({ length: 8 }, (_, i): Player => ({ id: `p${i}`, teamId: 4, name: `P${i}`, photoUrl: null, jerseyNo: i, position: "MID", squadRole: null, batchYear: null }));
it("builds a line-up tap by tap", () => {
  let places = placesFrom(squad, []);
  expect(missingFrom(squad, places)).toEqual(["Choose 6 more starters.", "Choose the goalkeeper."]);
  places = movePlayer(places, "p0", "keeper")!;
  places = movePlayer(places, "p1", "keeper")!; // replaces p0, who stays on the pitch
  expect(places).toMatchObject({ p0: "starts", p1: "keeper" });
  for (const id of ["p2", "p3", "p4", "p5"]) places = movePlayer(places, id, "starts")!;
  expect(missingFrom(squad, places)).toEqual([]);
  expect(movePlayer(places, "p6", "starts")).toBeNull();
  places = movePlayer(places, "p7", "absent")!;
  const input = lineupInput(places);
  expect(input).toEqual({ starters: ["p0", "p1", "p2", "p3", "p4", "p5"], keeperId: "p1", bench: ["p6"] });
  const entries = [...input.starters, ...input.bench].map((playerId): LineupEntry =>
    ({ matchId: 1, teamId: 4, playerId, isStarter: playerId !== "p6", isKeeper: playerId === "p1" }));
  expect(placesFrom(squad, entries)).toEqual(places);
  expect(missingFrom(squad.slice(0, 5), {})).toEqual(["Add 1 more player to the squad."]);
});
