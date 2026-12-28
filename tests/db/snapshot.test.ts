import { beforeAll, describe, expect, it } from "vitest";
import { openGambles, saveGamble } from "@/lib/server/gambles";
import { voidEvent } from "@/lib/server/events";
import { endFirstHalf } from "@/lib/server/matches";
import { loadTournament } from "@/lib/server/data";
import { buildSnapshot } from "@/lib/server/snapshot";
import type { AppUser } from "@/lib/server/roles";
import { resetDb, sql } from "../helpers/db";
import { createSquads, createUser, playMatch } from "../helpers/factories";

describe("public snapshot", () => {
  let admin: AppUser, captain: AppUser;
  const take = async () => buildSnapshot(await loadTournament(), Date.now());

  beforeAll(async () => {
    await resetDb();
    [admin, captain] = await Promise.all([createUser("admin"), createUser("captain", 4)]);
    await createSquads([4, 5]);
  });

  it("says only that a gamble is sealed when one is placed or locked, and never holds private data", async () => {
    const strip = (s: Awaited<ReturnType<typeof take>>) => JSON.stringify({ ...s, serverNow: "", schedule: [], gambles: [] });
    const before = strip(await take());
    expect((await saveGamble(captain, { matchId: 1, pick: "win" })).ok).toBe(true);
    const [sealed] = await sql<{ ciphertext: string; salt: string }>("select ciphertext, salt from public.gambles");
    const after = await take();
    expect(strip(after)).toBe(before);
    expect(after.gambles.find((g) => g.teamId === 4)).toEqual({ teamId: 4, status: "sealed", pick: null, result: null });

    await playMatch(1, "first_half", admin, { home: 1 });
    const text = JSON.stringify(await take());
    expect(JSON.parse(text).openedGambles).toEqual([]);
    for (const secret of [sealed!.ciphertext, sealed!.salt, captain.email, captain.id, admin.id, admin.email]) {
      expect(text).not.toContain(secret);
    }
    expect(text).not.toMatch(/created_?by|locked|voidedAt|ciphertext/i);
  });

  it("says an opened gamble is open, shows it only at full time, resolves names and leaves out undone events", async () => {
    const version = (await loadTournament()).matches[0]!.version;
    expect((await endFirstHalf(admin, { matchId: 1, expectedVersion: version })).ok).toBe(true);
    expect((await openGambles(admin, { matchId: 1 })).ok).toBe(true);
    let s = await take();
    expect(s.openedGambles).toEqual([]);
    expect(s.gambles.find((g) => g.teamId === 4)).toEqual({ teamId: 4, status: "opened", pick: null, result: null });
    expect(JSON.stringify(s)).not.toContain('"win"');
    const goal = s.current!.events.find((e) => e.type === "goal")!;
    expect(s.scores[1]).toMatchObject({ home: 1, away: 0 });
    expect((await voidEvent(admin, { id: goal.id })).ok).toBe(true);
    s = await take();
    expect(s.scores[1]).toMatchObject({ home: 0, away: 0 });
    expect(s.current!.events.some((e) => e.id === goal.id)).toBe(false);

    for (const fn of ["start_second_half", "end_second_half"]) {
      expect(s.openedGambles).toEqual([]);
      await sql(`select public.${fn}(1::smallint, (select version from public.matches where id = 1), $1)`, [admin.id]);
      s = await take();
    }
    expect(s.openedGambles).toMatchObject([{ matchId: 1, teamId: 4, pick: "win" }]);
    expect(s.gambles.find((g) => g.teamId === 4)).toMatchObject({ pick: "win", result: "drawn" });
  });
});
