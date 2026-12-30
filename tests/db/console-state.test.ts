import { beforeEach, expect, it } from "vitest";
import { loadConsoleState, loadListState } from "@/app/console/load";
import type { AppUser } from "@/lib/server/roles";
import { resetDb, sql } from "../helpers/db";
import { createSquads, createUser, placeGamble, playMatch } from "../helpers/factories";

let admin: AppUser;
beforeEach(async () => {
  await resetDb();
  admin = await createUser("admin");
  await createSquads();
});

it("says that a gamble is on the match only from half time, and never sends the sealed parts", async () => {
  const sealed = await placeGamble(1, 4, "win");
  const seen = async () => {
    const state = await loadConsoleState(admin, 1);
    for (const part of Object.values(sealed)) expect(JSON.stringify(state)).not.toContain(part);
    return [state.sealedTeamIds, state.openedGambles.map((g) => g.teamId)];
  };
  expect(await seen()).toEqual([null, []]);
  await playMatch(1, "first_half", admin);
  expect(await seen()).toEqual([null, []]);
  await sql("select public.end_first_half(1::smallint, 1, $1)", [admin.id]);
  expect(await seen()).toEqual([[4], []]);
  await sql("select public.start_second_half(1::smallint, 2, $1)", [admin.id]);
  expect(await seen()).toEqual([null, [4]]);
});

it("offers each team's last line-up and names the live match", async () => {
  await playMatch(1, "finished", admin);
  await playMatch(3, "first_half", admin); // other teams
  const state = await loadConsoleState(admin, 5); // Inter Mommy (4) v Comeback 11 (6)
  expect(state.teams.map((t) => t.id)).toEqual([4, 6]);
  expect(state.lineups).toEqual([]);
  expect(new Set(state.previousLineups.map((l) => `${l.matchId}:${l.teamId}`))).toEqual(new Set(["1:4"]));
  expect(state.previousLineups.filter((l) => l.isStarter)).toHaveLength(6);
  expect(state).toMatchObject({ otherLiveMatchId: 3, nextMatchId: 2 });
  expect((await loadConsoleState(admin, 10)).teams).toEqual([]);
});

it("lets a later group match go first, and offers its line-up to an earlier one", async () => {
  await playMatch(5, "finished", admin); // Inter Mommy (4) v Comeback 11 (6)
  const state = await loadConsoleState(admin, 1);
  expect(new Set(state.previousLineups.map((l) => `${l.matchId}:${l.teamId}`))).toEqual(new Set(["5:4"]));
  expect((await loadConsoleState(admin, 5)).nextMatchId).toBe(1);
});

it("is for admins", async () => {
  for (const user of [null, await createUser("viewer"), await createUser("captain", 4)]) {
    await expect(loadConsoleState(user, 1)).rejects.toThrow(/not_signed_in|not_allowed/);
    await expect(loadListState(user)).rejects.toThrow(/not_signed_in|not_allowed/);
  }
});
