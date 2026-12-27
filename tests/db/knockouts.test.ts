import { beforeAll, expect, it } from "vitest";
import { generateCode, sealGamble } from "@/lib/gamble/crypto";
import { loadTournament } from "@/lib/server/data";
import { saveGamble } from "@/lib/server/gambles";
import { confirmTopFour, currentBracket, knockoutState, makeBackup, makeScoresFile, settleTie } from "@/lib/server/knockouts";
import type { AppUser } from "@/lib/server/roles";
import { resetDb, sql } from "../helpers/db";
import { createSquads, createUser, playGroupStage, playMatch } from "../helpers/factories";

let organizer: AppUser, admin: AppUser, captain: AppUser;
beforeAll(async () => {
  await resetDb();
  [organizer, admin, captain] = await Promise.all([createUser("organizer"), createUser("admin"), createUser("captain", 4)]);
  await createSquads();
});

it("backs up and restores everything, including a sealed gamble", async () => {
  const sealed = await sealGamble({ matchId: 6, teamId: 4, pick: "win", code: generateCode() });
  await saveGamble(captain, { matchId: 6, ...sealed });
  await playMatch(1, "half_time", organizer, { home: 2, away: 1 });
  expect(await makeBackup(organizer)).toMatchObject({ ok: false, code: "not_allowed" });
  const made = await makeBackup(admin);
  if (!made.ok) throw new Error(made.error);
  const strip = async () => JSON.stringify({ ...(await loadTournament()), tosses: [] });
  const before = await strip();

  await resetDb();
  expect(await strip()).not.toBe(before);
  await sql("select public.restore_backup($1)", [JSON.stringify(made.data)]);
  expect(await strip()).toBe(before);
  expect(await sql("select ciphertext from public.gambles")).toEqual([{ ciphertext: sealed.ciphertext }]);

  // A bad file changes nothing.
  await expect(sql("select public.restore_backup($1)", [JSON.stringify({ ...made.data, match_events: [{ id: "x" }] })])).rejects.toThrow();
  await expect(sql("select public.restore_backup('{}')")).rejects.toThrow("not_a_backup");
  expect(await strip()).toBe(before);
});

it("needs finished groups and coin tosses, then takes the top four from the table", async () => {
  await resetDb();
  [organizer, admin] = await Promise.all([createUser("organizer"), createUser("admin")]);
  await createSquads();
  expect(await confirmTopFour(organizer)).toMatchObject({ code: "group_stage_unfinished" });
  // All nine drawn 0-0: every team is level on everything.
  await playGroupStage(organizer, Object.fromEntries(Array.from({ length: 9 }, (_, i) => [i + 1, { home: 0, away: 0 }])));
  expect(knockoutState(await loadTournament())).toMatchObject({ groupMatchesLeft: 0, topFour: null, bracket: "waiting" });
  expect(await confirmTopFour(organizer)).toMatchObject({ code: "toss_needed" });
  expect(await settleTie(organizer, { winningOrder: [1, 2] })).toMatchObject({ code: "no_such_tie" });
  expect(await settleTie(captain, { winningOrder: [6, 5, 4, 3, 2, 1] })).toMatchObject({ code: "not_allowed" });
  expect(await settleTie(organizer, { winningOrder: [6, 5, 4, 3, 2, 1] })).toMatchObject({ ok: true });

  expect(knockoutState(await loadTournament())).toMatchObject({ topFour: [6, 5, 4, 3], bracket: "ready", ties: [] });
  expect(await confirmTopFour(organizer)).toMatchObject({ ok: true });
  expect(knockoutState(await loadTournament()).bracket).toBe("confirmed");
});

it("plays the knockouts through to a champion, with penalties", async () => {
  await playMatch(10, "finished", organizer, { home: 1 }); // 6 beats 5
  await playMatch(11, "finished", organizer, { away: 2 }); // 3 beats 4
  await playMatch(12, "finished", organizer, { home: 1, away: 1, shootoutHome: 2, shootoutAway: 3 }); // 3 beats 5
  await playMatch(13, "finished", organizer, { home: 0, away: 1 });
  const data = await loadTournament();
  expect(data.matches.slice(9).map((m) => [m.homeTeamId, m.awayTeamId])).toEqual([[6, 5], [4, 3], [5, 3], [6, 3]]);
  expect(currentBracket(data).championId).toBe(3);
  expect(knockoutState(data).bracket).toBe("started");

  const file = await makeScoresFile(organizer);
  expect(file.ok && file.data).toContain('"Revengers FC"');
  expect(await makeScoresFile(captain)).toMatchObject({ code: "not_allowed" });
});
