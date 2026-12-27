import { expect, it } from "vitest";
import { generateCode, sealGamble } from "@/lib/gamble/crypto";
import { loadTournament } from "@/lib/server/data";
import { openWithCode, saveGamble } from "@/lib/server/gambles";
import { confirmTopFour, currentBracket } from "@/lib/server/knockouts";
import type { AppUser } from "@/lib/server/roles";
import { buildSnapshot } from "@/lib/server/snapshot";
import type { Pick } from "@/lib/types";
import { resetDb, sql } from "../helpers/db";
import { createSquads, createUser, playMatch } from "../helpers/factories";

// Home goals, away goals. Fixtures: 4v5, 2v3, 4v6, 1v3, 6v5, 1v4, 2v5, 3v6, 1v2.
const SCORES: [number, number][] = [[2, 1], [0, 0], [1, 1], [3, 0], [2, 0], [1, 2], [1, 0], [2, 2], [2, 1]];
const GAMBLES: { matchId: number; teamId: number; pick: Pick; open: boolean }[] = [
  { matchId: 6, teamId: 1, pick: "win", open: true }, // lost: -1
  { matchId: 7, teamId: 2, pick: "win", open: true }, // won: +1
  { matchId: 4, teamId: 3, pick: "loss", open: true }, // lost, as predicted: +1
  { matchId: 3, teamId: 4, pick: "win", open: true }, // drew: 0
  { matchId: 5, teamId: 6, pick: "win", open: false }, // would have been right, but never opened: -1
  // Team 5 never gambles: -1
];

it("plays all 13 matches with gambles and matches a table worked out by hand", async () => {
  await resetDb();
  await createSquads();
  const organizer = await createUser("organizer");
  const captains: AppUser[] = [];
  for (const g of GAMBLES) captains.push(await createUser("captain", g.teamId));
  const step = (fn: string, id: number) =>
    sql(`select public.${fn}($1::smallint, (select version from public.matches where id = $1), $2)`, [id, organizer.id]);

  for (let id = 1; id <= 9; id++) {
    const [home, away] = SCORES[id - 1]!;
    const i = GAMBLES.findIndex((g) => g.matchId === id);
    const code = generateCode();
    if (i >= 0) {
      const { matchId, teamId, pick } = GAMBLES[i]!;
      expect(await saveGamble(captains[i]!, { matchId, ...(await sealGamble({ matchId, teamId, pick, code })) })).toMatchObject({ ok: true });
    }
    await playMatch(id, "half_time", organizer, { home, away });
    if (i >= 0 && GAMBLES[i]!.open) {
      expect(await openWithCode(organizer, { matchId: id, teamId: GAMBLES[i]!.teamId, code })).toMatchObject({ ok: true });
    }
    await step("start_second_half", id);
    await step("end_second_half", id);
  }

  const table = async () => buildSnapshot(await loadTournament(), Date.now());
  // Teams 1, 6 and 2 are level on 7. Three teams, so no head-to-head: goal difference +3, +2, 0.
  expect((await table()).standings.map((r) => [r.teamId, r.won, r.drawn, r.lost, r.goalDifference, r.gamblePoints, r.points])).toEqual([
    [4, 2, 1, 0, 2, 0, 10],
    [1, 2, 0, 1, 3, -1, 7],
    [6, 1, 2, 0, 2, -1, 7],
    [2, 1, 1, 1, 0, 1, 7],
    [3, 0, 2, 1, -3, 1, 5],
    [5, 0, 0, 3, -4, -1, -1],
  ]);

  expect(await confirmTopFour(organizer)).toMatchObject({ ok: true });
  await playMatch(10, "finished", organizer, { away: 1 }); // 4 v 1: 1 goes to the final
  await playMatch(11, "finished", organizer, { home: 1, away: 1, shootoutHome: 3, shootoutAway: 4 }); // 6 v 2: 2 on penalties
  await playMatch(12, "finished", organizer, { home: 2 }); // 4 v 2: 4
  await playMatch(13, "finished", organizer, { home: 1, away: 2 }); // 1 v 4
  const data = await loadTournament();
  expect(data.matches.slice(9).map((m) => [m.homeTeamId, m.awayTeamId])).toEqual([[4, 1], [6, 2], [4, 2], [1, 4]]);
  const end = await table();
  expect(currentBracket(data).championId).toBe(4);
  // Knockout goals never change the table.
  expect(end.standings.map((r) => r.points)).toEqual([10, 7, 7, 7, 5, -1]);
});
