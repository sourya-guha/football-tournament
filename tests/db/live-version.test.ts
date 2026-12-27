import { beforeAll, expect, it } from "vitest";
import { pg, resetDb, sql } from "../helpers/db";
import { createSquads, createUser, playMatch } from "../helpers/factories";

beforeAll(resetDb);

const version = async () => Number((await sql<{ version: string }>("select version from public.live_version"))[0]!.version);

it("goes up once for each saved change, and not for private ones", async () => {
  const before = await version();
  await sql("update public.teams set short_name = short_name"); // six rows, one change
  expect(await version()).toBe(before + 1);
  await sql("insert into public.site_visitors (id, is_phone) values (gen_random_uuid(), true)");
  expect(await version()).toBe(before + 1);

  const client = await pg().connect();
  try {
    await client.query("begin");
    await client.query("update public.matches set delay_min = 5 where id = 1");
    await client.query("rollback");
  } finally {
    client.release();
  }
  expect(await version()).toBe(before + 1);
});

it("goes up when a match is played", async () => {
  const admin = await createUser("admin");
  await createSquads([4, 5]);
  const before = await version();
  await playMatch(1, "first_half", admin, { home: 1 });
  expect(await version()).toBeGreaterThan(before);
});

it("keeps an award to one winner of the right sort", async () => {
  const add = (columns: string, values: string) => sql(`insert into public.awards (${columns}) values (${values})`);
  const player = "(select id from public.players where team_id = 4 limit 1)";
  await add("kind, team_id", "'winner', 4");
  await expect(add("kind, team_id", "'winner', 5")).rejects.toThrow("one_award_per_kind");
  await expect(add("kind, team_id", "'mvp', 4")).rejects.toThrow("check constraint");
  await expect(add("kind, player_id", `'motm', ${player}`)).rejects.toThrow("check constraint");
  await add("kind, player_id, match_id", `'motm', ${player}, 1`);
  await add("kind, player_id, match_id", `'motm', ${player}, 2`);
  await expect(add("kind, player_id, match_id", `'motm', ${player}, 2`)).rejects.toThrow("one_award_per_match");
});
