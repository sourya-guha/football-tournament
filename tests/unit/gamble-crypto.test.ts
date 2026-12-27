import { randomBytes } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { gambleKey, openGamble, sealGamble } from "@/lib/gamble/crypto";

const key = randomBytes(32);
const place = { matchId: 1, teamId: 4, key };

describe("sealed gambles", () => {
  it("opens with the site's key", () => {
    for (const pick of ["win", "loss"] as const) expect(openGamble(place, sealGamble(place, pick))).toBe(pick);
  });
  it("refuses another key, match or team, and altered data", () => {
    const sealed = sealGamble(place, "win");
    const other = sealGamble(place, "loss");
    expect(openGamble({ ...place, key: randomBytes(32) }, sealed)).toBeNull();
    expect(openGamble({ ...place, matchId: 3 }, sealed)).toBeNull();
    expect(openGamble({ ...place, teamId: 5 }, sealed)).toBeNull();
    expect(openGamble(place, { ...sealed, ciphertext: other.ciphertext })).toBeNull();
    // Flipping bits must not turn a win into a loss, nor may a cut-off tag be accepted.
    const flipped = Buffer.from(sealed.ciphertext, "base64");
    flipped[0]! ^= "W".charCodeAt(0) ^ "L".charCodeAt(0);
    expect(openGamble(place, { ...sealed, ciphertext: flipped.toString("base64") })).toBeNull();
    expect(openGamble(place, { ...sealed, ciphertext: flipped.subarray(0, 6).toString("base64") })).toBeNull();
  });
  it("hides the pick's length and never repeats output", () => {
    const [a, b] = [sealGamble(place, "win"), sealGamble(place, "loss")];
    expect(a.ciphertext.length).toBe(b.ciphertext.length);
    expect(a.salt).not.toBe(b.salt);
    expect(sealGamble(place, "win").ciphertext).not.toBe(a.ciphertext);
  });
});

describe("the key", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("must be there and long enough", () => {
    for (const bad of ["", "short", randomBytes(16).toString("base64")]) {
      vi.stubEnv("GAMBLE_KEY", bad);
      expect(gambleKey).toThrow("GAMBLE_KEY");
    }
    vi.stubEnv("GAMBLE_KEY", key.toString("base64"));
    expect(gambleKey()).toEqual(key);
  });
});
