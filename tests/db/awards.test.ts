import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { GET } from "@/app/(public)/awards/latest/route";
import { listAudit } from "@/lib/server/admin";
import { adminAwards, awardChoice, publicAwards, saveAward, withdrawAward } from "@/lib/server/awards";
import type { AppUser } from "@/lib/server/roles";
import { pg, resetDb, sql } from "../helpers/db";
import { createSquads, createUser, getMatch, playMatch, type Squads } from "../helpers/factories";

let admin: AppUser, captain: AppUser, viewer: AppUser, squads: Squads;

beforeEach(async () => {
  await resetDb();
  [admin, captain, viewer] = await Promise.all([createUser("admin"), createUser("captain", 4), createUser("viewer")]);
  squads = await createSquads([2, 4, 5]);
});

type Save = Parameters<typeof saveAward>[1];
const save = (input: Partial<Save> & Pick<Save, "kind" | "winnerId">, user: AppUser | null = admin) =>
  saveAward(user, { announce: false, seen: null, ...input });
const picked = async (kind: string) => {
  const all = await adminAwards(admin);
  if (!all.ok) throw new Error(all.error);
  return all.data.find((a) => a.kind === kind)!;
};
const log = () => sql<{ actor: string; action: string; target: string; before: Record<string, unknown> | null; after: Record<string, unknown> }>(
  "select actor, action, target, before, after from public.audit_log where action like '%_award' order by id");
const code = async (p: Promise<{ ok: boolean; code?: string }>) => (await p).code;

it("is chosen, announced, corrected and withdrawn, and every step is logged", async () => {
  const [first, second] = squads[4].playerIds;
  expect(await save({ kind: "mvp", winnerId: first })).toEqual({ ok: true, data: undefined });
  expect((await publicAwards()).awards).toEqual([]);

  expect(await save({ kind: "mvp", winnerId: first, announce: true, seen: (await picked("mvp")).seen })).toMatchObject({ ok: true });
  const announced = (await publicAwards()).awards;
  expect(announced).toMatchObject([{ kind: "mvp", matchId: null, winner: "Player 4-1", detail: "Inter Mommy" }]);

  expect(await save({ kind: "mvp", winnerId: second, note: " 5 goals ", announce: true, seen: (await picked("mvp")).seen })).toMatchObject({ ok: true });
  const corrected = (await publicAwards()).awards;
  expect(corrected).toMatchObject([{ winner: "Player 4-2", detail: "5 goals" }]);
  expect(corrected[0]!.id).not.toBe(announced[0]!.id);

  const { id, seen } = await picked("mvp");
  expect(await withdrawAward(admin, { id, seen })).toMatchObject({ ok: true });
  expect((await publicAwards()).awards).toEqual([]);
  expect(await picked("mvp")).toMatchObject({ winner: "Player 4-2", announced: false });

  const entries = await log();
  expect(entries.map((e) => [e.action, e.target, e.actor])).toEqual(
    ["choose_award", "announce_award", "correct_award", "withdraw_award"].map((a) => [a, "award:mvp", admin.id]));
  expect(entries[0]!.before).toBeNull();
  expect(entries[2]).toMatchObject({ before: { player_id: first }, after: { player_id: second, note: "5 goals" } });
  expect(entries[3]!.before!.announced_at).toBeTruthy();
  expect(entries[3]!.after.announced_at).toBeNull();
  expect(await listAudit(viewer)).toMatchObject({ code: "not_allowed" });
});

it("only lets admins look, choose, announce, correct or withdraw", async () => {
  await save({ kind: "winner", winnerId: "4", announce: true });
  const { id, seen } = await picked("winner");
  for (const user of [null, viewer, captain]) {
    const expected = user ? "not_allowed" : "not_signed_in";
    expect(await code(save({ kind: "mvp", winnerId: squads[4].playerIds[0] }, user))).toBe(expected);
    expect(await code(save({ kind: "winner", winnerId: "5", announce: true, seen }, user))).toBe(expected);
    expect(await code(withdrawAward(user, { id, seen }))).toBe(expected);
    expect(await code(adminAwards(user))).toBe(expected);
    expect(await code(awardChoice(user, { kind: "mvp" }))).toBe(expected);
  }
  // The database checks again.
  const forged: AppUser = { ...captain, role: "admin" };
  expect(await code(save({ kind: "winner", winnerId: "5", announce: true, seen }, forged))).toBe("not_allowed");
  expect(await code(withdrawAward(forged, { id, seen }))).toBe("not_allowed");
  expect((await publicAwards()).awards).toMatchObject([{ winner: "Inter Mommy" }]);
  expect(await log()).toHaveLength(1);
});

it("never sends an unannounced award, or who chose it, to the public", async () => {
  await save({ kind: "golden-boot", winnerId: squads[4].playerIds[2], note: "Secret note" });
  await save({ kind: "winner", winnerId: "5", announce: true });
  const response = await GET();
  expect(response.headers.get("Cache-Control")).toBe("public, max-age=0, must-revalidate");
  const text = await response.text();
  expect(JSON.parse(text).awards).toHaveLength(1);
  for (const secret of ["golden-boot", "Player 4-3", squads[4].playerIds[2], "Secret note", admin.id, admin.email]) expect(text).not.toContain(secret);
});

describe("Man of the Match", () => {
  const motm = (winnerId: string, matchId: number | null = 1) => save({ kind: "motm", matchId, winnerId, announce: true });

  it("waits for full time, and goes to a player from one of the two teams", async () => {
    await playMatch(1, "second_half", admin, { home: 1 }); // teams 4 and 5
    expect(await code(motm(squads[4].playerIds[1]))).toBe("match_not_finished");
    expect(await code(awardChoice(admin, { kind: "motm", matchId: 1 }))).toBe("match_not_finished");
    await sql("select public.end_second_half(1::smallint, $1, $2)", [(await getMatch(1)).version, admin.id]);
    expect(await code(motm(squads[2].playerIds[1]))).toBe("player_not_in_match");
    expect(await motm(squads[5].playerIds[1])).toMatchObject({ ok: true });
    expect((await publicAwards()).awards).toMatchObject([{ kind: "motm", matchId: 1, winner: "Player 5-2" }]);
    expect((await log())[0]).toMatchObject({ action: "announce_award", target: "match:1" });
    const choice = await awardChoice(admin, { kind: "motm", matchId: 1 });
    expect(choice.ok && new Set(choice.data.candidates.map((c) => c.detail.split(", ")[1]))).toEqual(new Set(["Inter Mommy", "Gooners FC"]));
  });

  it("needs a match, and nothing else has one", async () => {
    expect(await code(motm(squads[4].playerIds[1], null))).toBe("invalid_input");
    expect(await code(save({ kind: "mvp", matchId: 1, winnerId: squads[4].playerIds[1] }))).toBe("invalid_input");
  });
});

it("gives teams' awards to teams and players' awards to players in a squad", async () => {
  const [stays, leaves] = squads[4].playerIds;
  expect(await code(save({ kind: "winner", winnerId: stays }))).toBe("invalid_input");
  expect(await code(save({ kind: "mvp", winnerId: "4" }))).toBe("invalid_input");
  expect(await code(save({ kind: "mvp", winnerId: randomUUID() }))).toBe("player_not_found");
  await expect(sql("select public.save_award('mvp', null, 4::smallint, null, null, false, null, $1)", [admin.id])).rejects.toThrow("invalid_input");

  // Leaving the squad later doesn't take an award away, but such a player can't be given a new one.
  await save({ kind: "mvp", winnerId: leaves, announce: true });
  await sql("update public.players set removed_at = now() where id = $1", [leaves]);
  expect(await code(save({ kind: "defender", winnerId: leaves }))).toBe("player_not_found");
  expect(await save({ kind: "mvp", winnerId: leaves, note: "Best of all", announce: true, seen: (await picked("mvp")).seen })).toMatchObject({ ok: true });
  expect(await picked("mvp")).toMatchObject({ winner: "Player 4-2", note: "Best of all" });
});

it("lets two players share Golden Boot or Best Defender, and nothing else", async () => {
  const [a, b] = squads[4].playerIds;
  const c = squads[5].playerIds[0];
  for (const kind of ["golden-boot", "defender"] as const) {
    expect(await save({ kind, winnerId: a, secondId: c, note: "Private note" })).toMatchObject({ ok: true });
    const before = await publicAwards();
    expect(before.awards.some((x) => x.kind === kind)).toBe(false); // both stay private
    expect(JSON.stringify(before)).not.toContain("Private note");
    expect(await picked(kind)).toMatchObject({ winnerId: a, secondId: c, winner: "Player 4-1 and Player 5-1" });
    expect(await save({ kind, winnerId: a, secondId: c, announce: true, seen: (await picked(kind)).seen })).toMatchObject({ ok: true });
  }
  const [boot] = (await publicAwards()).awards.filter((x) => x.kind === "golden-boot");
  expect(boot).toMatchObject({
    winner: "Player 4-1 and Player 5-1", detail: null,
    shared: [{ name: "Player 4-1", team: "Inter Mommy" }, { name: "Player 5-1", team: "Gooners FC" }],
  });

  // The same one twice, a stranger, and awards that can't be shared.
  const { seen } = await picked("golden-boot"); // announced without the note
  expect(await code(save({ kind: "golden-boot", winnerId: a, secondId: a, announce: true, seen }))).toBe("invalid_input");
  expect(await code(save({ kind: "golden-boot", winnerId: a, secondId: randomUUID(), announce: true, seen }))).toBe("player_not_found");
  expect(await code(save({ kind: "mvp", winnerId: a, secondId: b }))).toBe("invalid_input");
  await expect(sql("select public.save_award('mvp', null, null, $1, null, false, null, $2, $3)", [a, admin.id, b])).rejects.toThrow("invalid_input");

  // The second may leave the squad and keep it. Then back to one winner, with no trace of the other.
  await sql("update public.players set removed_at = now() where id = $1", [c]);
  expect(await save({ kind: "golden-boot", winnerId: a, secondId: c, announce: true, note: "6 goals each", seen })).toMatchObject({ ok: true });
  expect(await save({ kind: "golden-boot", winnerId: b, announce: true, seen: (await picked("golden-boot")).seen })).toMatchObject({ ok: true });
  const after = (await publicAwards()).awards.find((x) => x.kind === "golden-boot")!;
  expect(after).toMatchObject({ winner: "Player 4-2", detail: "Inter Mommy" });
  expect(after.shared).toBeUndefined();
});

it("refuses a change made from an old screen", async () => {
  const [first, second] = squads[4].playerIds;
  await save({ kind: "mvp", winnerId: first });
  const old = await picked("mvp");
  expect(await code(save({ kind: "mvp", winnerId: second }))).toBe("award_changed"); // thought nobody was chosen
  await save({ kind: "mvp", winnerId: second, seen: old.seen });
  expect(await code(save({ kind: "mvp", winnerId: first, announce: true, seen: old.seen }))).toBe("award_changed");
  expect(await code(withdrawAward(admin, { id: old.id, seen: (await picked("mvp")).seen }))).toBe("award_changed"); // not announced
  // An announced award is only made private by withdrawing it.
  await save({ kind: "mvp", winnerId: second, announce: true, seen: (await picked("mvp")).seen });
  expect(await code(save({ kind: "mvp", winnerId: first, seen: (await picked("mvp")).seen }))).toBe("award_changed");

  // Two admins choosing at the same moment: one wins.
  const both = await Promise.all([save({ kind: "defender", winnerId: first }), save({ kind: "defender", winnerId: second })]);
  expect(both.filter((r) => r.ok)).toHaveLength(1);
  expect(both.find((r) => !r.ok)).toMatchObject({ code: "award_changed" });
});

it("changes nothing if the log can't be written", async () => {
  const client = await pg().connect();
  try {
    await client.query("begin");
    await client.query("alter table public.audit_log add constraint test_refuse check (action <> 'choose_award') not valid");
    await client.query("savepoint s");
    await expect(client.query("select public.save_award('winner', null, 4::smallint, null, null, false, null, $1)", [admin.id])).rejects.toThrow("test_refuse");
    await client.query("rollback to s");
    expect((await client.query("select 1 from public.awards")).rowCount).toBe(0);
  } finally {
    await client.query("rollback");
    client.release();
  }
});

it("shows goals, assists, saves and goals let in, without choosing anyone", async () => {
  await playMatch(1, "first_half", admin, { away: 1 }); // the keeper of team 4 lets one in
  const [keeper, scorer, assister, , , , sub] = squads[4].playerIds;
  const event = (team: number, type: string, player: string | null, related: string | null, second: number) =>
    sql("select public.record_event($1, 1::smallint, $2::smallint, $3::public.event_type, $4, $5, 1::smallint, $6, now(), $7)",
      [randomUUID(), team, type, player, related, second * 1000, admin.id]);
  await event(4, "goal", scorer, assister, 10);
  await event(4, "save", keeper, null, 20);
  await event(4, "sub", keeper, sub!, 30);
  await event(5, "goal", null, null, 40);
  await event(4, "own_goal", scorer, null, 50);
  await sql("select public.end_first_half(1::smallint, 1, $1)", [admin.id]);
  await sql("select public.start_second_half(1::smallint, 2, $1)", [admin.id]);
  await sql("select public.end_second_half(1::smallint, 3, $1)", [admin.id]);

  for (const input of [{ kind: "motm", matchId: 1 }, { kind: "golden-boot" }] as const) {
    const choice = await awardChoice(admin, input);
    if (!choice.ok) throw new Error(choice.error);
    expect(choice.data.award).toBeNull();
    const stats = (id: string | undefined) => choice.data.candidates.find((c) => c.id === id)?.stats;
    expect(stats(keeper)).toMatchObject({ goals: 0, assists: 0, saves: 1, inGoal: { letIn: 1 } });
    expect(stats(sub)).toMatchObject({ goals: 0, assists: 0, saves: 0, inGoal: { letIn: 2 } });
    expect(stats(scorer)).toMatchObject({ goals: 1, assists: 0, saves: 0, inGoal: null });
    expect(stats(assister)).toMatchObject({ goals: 0, assists: 1, saves: 0, inGoal: null });
    expect(stats(squads[5].playerIds[0])).toMatchObject({ inGoal: { letIn: 1 } });
    if (input.kind === "golden-boot") expect(choice.data.candidates[0]).toMatchObject({ id: scorer, rank: 1 });
  }
  expect(await sql("select 1 from public.awards")).toEqual([]);
});
