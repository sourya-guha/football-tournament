import { beforeAll, describe, expect, it } from "vitest";
import { GET } from "@/app/api/match/[id]/route";
import { generateCode, sealGamble } from "@/lib/gamble/crypto";
import type { MatchDetail } from "@/lib/match-detail";
import { loadTournament } from "@/lib/server/data";
import { voidEvent } from "@/lib/server/events";
import { saveGamble } from "@/lib/server/gambles";
import { buildMatchDetail } from "@/lib/server/match-detail";
import type { AppUser } from "@/lib/server/roles";
import { resetDb, sql } from "../helpers/db";
import { addEvents, createSquads, createUser, playMatch, type Squads } from "../helpers/factories";

const get = (id: string) => GET(new Request(`http://localhost/api/match/${id}`), { params: Promise.resolve({ id }) });
// The endpoint may answer from data a second old, so changes are checked on what it builds from.
const fresh = async (id: number) => buildMatchDetail(await loadTournament(), id, Date.now())!;

describe("GET /api/match/[id]", () => {
  let organizer: AppUser, captain: AppUser, squads: Squads;
  const code = generateCode();

  beforeAll(async () => {
    await resetDb();
    [organizer, captain] = await Promise.all([createUser("organizer"), createUser("captain", 4)]);
    squads = await createSquads([3, 4, 5]);
  });

  it("does not show that a gamble was placed or locked", async () => {
    const strip = (d: MatchDetail) => JSON.stringify({ ...d, serverNow: "" });
    const before = strip(await fresh(1));
    const sealed = await sealGamble({ matchId: 1, teamId: 4, pick: "loss", code });
    expect((await saveGamble(captain, { matchId: 1, ...sealed })).ok).toBe(true);
    expect(strip(await fresh(1))).toBe(before);

    await playMatch(1, "half_time", organizer, { home: 2, away: 1 });
    const res = await get("1");
    expect(res.status).toBe(200);
    const text = await res.text();
    for (const secret of [sealed.ciphertext, sealed.commitment, sealed.salt, code, captain.email, captain.id, organizer.email, organizer.id]) {
      expect(text).not.toContain(secret);
    }
    expect(text).not.toMatch(/gambl|pick|created_?by|locked|email|user_?id/i);
  });

  it("holds this match's events, line-ups and squads only", async () => {
    const detail = await fresh(1);
    expect(Object.keys(detail).sort()).toEqual(["events", "formerPlayers", "lineups", "matchId", "players", "serverNow"]);
    expect(detail.events).toHaveLength(3);
    expect(detail.lineups).toHaveLength(16);
    expect(new Set(detail.players.map((p) => p.teamId))).toEqual(new Set([4, 5]));
    expect(detail.formerPlayers).toEqual([]);
    expect((await fresh(2)).events).toEqual([]);
  });

  it("leaves out undone events and keeps the names of removed players who took part", async () => {
    const goal = (await fresh(1)).events[0]!;
    expect((await voidEvent(organizer, { id: goal.id })).ok).toBe(true);
    const gone = squads[4].playerIds[7]!;
    await sql("update public.players set removed_at = now() where id = any($1)", [[gone, squads[3].playerIds[7]]]);
    const detail = await fresh(1);
    expect(detail.events.some((e) => e.id === goal.id || e.voided)).toBe(false);
    expect(detail.players.some((p) => p.id === gone)).toBe(false);
    expect(detail.formerPlayers.map((p) => p.id)).toEqual([gone]);
  });

  it("is cached like the live feed, and answers 404 without caching for anything else", async () => {
    const ok = await get("2");
    expect(ok.headers.get("Cache-Control")).toBe("public, max-age=0, must-revalidate");
    expect(ok.headers.get("Vercel-CDN-Cache-Control")).toBe("max-age=2, stale-while-revalidate=3");
    for (const id of ["0", "14", "99", "-1", "1.5", "01", "1 or 1=1", "abc", ""]) {
      const res = await get(id);
      expect([id, res.status, res.headers.get("Cache-Control")]).toEqual([id, 404, "no-store"]);
    }
  });

  it("counts later events", async () => {
    await addEvents(1, 5, "corner", 2, organizer);
    expect((await fresh(1)).events.filter((e) => e.type === "corner")).toHaveLength(2);
  });
});
