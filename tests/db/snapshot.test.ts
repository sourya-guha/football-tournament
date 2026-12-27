import { beforeAll, describe, expect, it } from "vitest";
import { generateCode, sealGamble } from "@/lib/gamble/crypto";
import { openWithCode, saveGamble } from "@/lib/server/gambles";
import { voidEvent } from "@/lib/server/events";
import { endFirstHalf } from "@/lib/server/matches";
import { loadTournament } from "@/lib/server/data";
import { buildSnapshot } from "@/lib/server/snapshot";
import type { AppUser } from "@/lib/server/roles";
import { resetDb } from "../helpers/db";
import { createSquads, createUser, playMatch } from "../helpers/factories";

describe("public snapshot", () => {
  let organizer: AppUser, captain: AppUser;
  const code = generateCode();
  const take = async () => buildSnapshot(await loadTournament(), Date.now());

  beforeAll(async () => {
    await resetDb();
    [organizer, captain] = await Promise.all([createUser("organizer"), createUser("captain", 4)]);
    await createSquads([4, 5]);
  });

  it("says only that a gamble is sealed when one is placed or locked, and never holds private data", async () => {
    const strip = (s: Awaited<ReturnType<typeof take>>) => JSON.stringify({ ...s, serverNow: "", schedule: [], gambles: [] });
    const before = strip(await take());
    const sealed = await sealGamble({ matchId: 1, teamId: 4, pick: "win", code });
    expect((await saveGamble(captain, { matchId: 1, ...sealed })).ok).toBe(true);
    const after = await take();
    expect(strip(after)).toBe(before);
    expect(after.gambles.find((g) => g.teamId === 4)).toEqual({ teamId: 4, status: "sealed", pick: null, result: null });

    await playMatch(1, "first_half", organizer, { home: 1 });
    const text = JSON.stringify(await take());
    expect(JSON.parse(text).openedGambles).toEqual([]);
    for (const secret of [sealed.ciphertext, sealed.commitment, sealed.salt, code, captain.email, captain.id, organizer.id, organizer.email]) {
      expect(text).not.toContain(secret);
    }
    expect(text).not.toMatch(/created_?by|locked|voidedAt|ciphertext/i);
  });

  it("shows the gamble once opened, resolves names and leaves out undone events", async () => {
    const version = (await loadTournament()).matches[0]!.version;
    expect((await endFirstHalf(organizer, { matchId: 1, expectedVersion: version })).ok).toBe(true);
    expect((await openWithCode(captain, { matchId: 1, teamId: 4, code })).ok).toBe(true);
    let s = await take();
    expect(s.openedGambles).toMatchObject([{ matchId: 1, teamId: 4, pick: "win" }]);
    const goal = s.current!.events.find((e) => e.type === "goal")!;
    expect(s.scores[1]).toMatchObject({ home: 1, away: 0 });
    expect((await voidEvent(organizer, { id: goal.id })).ok).toBe(true);
    s = await take();
    expect(s.scores[1]).toMatchObject({ home: 0, away: 0 });
    expect(s.current!.events.some((e) => e.id === goal.id)).toBe(false);
  });
});
