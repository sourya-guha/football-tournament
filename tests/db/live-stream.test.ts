import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/live/route";
import { GET as STREAM } from "@/app/api/live/stream/route";
import * as data from "@/lib/server/data";
import type { AppUser } from "@/lib/server/roles";
import * as liveVersion from "@/lib/server/live-version";
import { resetDb, sql } from "../helpers/db";
import { addEvents, createSquads, createUser, placeGamble, playMatch } from "../helpers/factories";

const live = (query = "") => GET(new Request(`http://localhost/api/live${query}`));
const version = async () => Number((await sql<{ version: string }>("select version from public.live_version"))[0]!.version);
const load = vi.spyOn(data, "loadTournament");
const { versionBroadcast } = liveVersion;
let admin: AppUser;

beforeAll(async () => {
  await resetDb();
  admin = await createUser("admin");
  await createSquads([4, 5]);
  await placeGamble(1, 4, "win");
  await playMatch(1, "first_half", admin);
});

describe("GET /api/live?v=", () => {
  beforeEach(async () => {
    await new Promise((r) => setTimeout(r, 1100)); // starts without anything in memory
    load.mockClear();
  });

  it("never answers with older data, even straight after an answer from memory", async () => {
    for (let goals = 1; goals <= 5; goals++) {
      await live(); // now held in memory for a second
      await addEvents(1, 4, "goal", 1, admin);
      const v = await version();
      const body = await (await live(`?v=${v}`)).json();
      expect(body.version).toBeGreaterThanOrEqual(v);
      expect(body.scores[1].home).toBe(goals);
    }
  });

  it("loads the data once for a crowd", async () => {
    await live();
    await addEvents(1, 4, "corner", 1, admin);
    const v = await version();
    load.mockClear();
    const all = await Promise.all(Array.from({ length: 50 }, () => live(`?v=${v}`)));
    expect(all.every((r) => r.status === 200)).toBe(true);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("refuses versions that don't exist yet, without storing the answer or loading any data", async () => {
    const v = await version();
    await live();
    load.mockClear();
    const answers = await Promise.all(Array.from({ length: 30 }, (_, i) => live(`?v=${v + 1 + i * 1000}`)));
    for (const res of answers) expect([res.status, res.headers.get("Cache-Control")]).toEqual([409, "no-store"]);
    expect(load).not.toHaveBeenCalled();
  });

  it("answers old versions from memory and refuses anything that is not a version", async () => {
    const old = await Promise.all([1, 2, 3, 4].map((v) => live(`?v=${v}`)));
    expect(old.map((r) => r.status)).toEqual([200, 200, 200, 200]);
    expect(old[0]!.headers.get("Vercel-CDN-Cache-Control")).toBe("max-age=2, stale-while-revalidate=3");
    expect(load).toHaveBeenCalledTimes(1);
    for (const bad of ["", "0", "-1", "01", "1.5", "1e3", "abc", "9".repeat(16), "1%20", "NaN"]) {
      const res = await live(`?v=${bad}`);
      expect([bad, res.status, res.headers.get("Cache-Control")]).toEqual([bad, 400, "no-store"]);
    }
    expect(load).toHaveBeenCalledTimes(1);
  });
});

it("still answers when the version can't be read, because pages depend on it", async () => {
  await new Promise((r) => setTimeout(r, 1100));
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const read = vi.spyOn(liveVersion, "readVersion").mockRejectedValue(new Error("too slow"));
  const res = await live();
  read.mockRestore();
  log.mockRestore();
  expect(res.status).toBe(200);
  const body = await res.json();
  expect(body.teams).toHaveLength(6);
  expect(body).not.toHaveProperty("version");
});

describe("GET /api/live/stream", () => {
  afterEach(() => void vi.unstubAllEnvs());

  it("sends version numbers and nothing else, and cleans up when the phone leaves", async () => {
    const phone = new AbortController();
    const res = STREAM(new Request("http://localhost/api/live/stream", { signal: phone.signal }));
    expect(res.headers.get("Content-Type")).toContain("text/event-stream");
    expect(res.headers.get("Cache-Control")).toBe("no-store, no-transform");
    const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
    const before = await version();
    expect((await reader.read()).value).toBe(`data: ${before}\n\n`);
    await addEvents(1, 5, "goal", 1, admin);
    expect((await reader.read()).value).toBe(`data: ${before + 1}\n\n`);
    expect(versionBroadcast.size()).toBe(1);
    phone.abort();
    expect(versionBroadcast.size()).toBe(0);

    const other = STREAM(new Request("http://localhost/api/live/stream"));
    expect(versionBroadcast.size()).toBe(1);
    await other.body!.cancel();
    expect(versionBroadcast.size()).toBe(0);
  });

  it("only says so when switched off", async () => {
    vi.stubEnv("LIVE_STREAM", "off");
    const res = STREAM(new Request("http://localhost/api/live/stream"));
    expect(await res.text()).toBe("event: off\ndata: 1\n\n");
    expect(versionBroadcast.size()).toBe(0);
  });
});
