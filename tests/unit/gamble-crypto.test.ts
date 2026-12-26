import { describe, expect, it } from "vitest";
import { generateCode, normaliseCode, openGamble, sealGamble } from "@/lib/gamble/crypto";

const base = { matchId: 1, teamId: 4 };

describe("sealed gambles", () => {
  it("opens with the right code, however it is typed", async () => {
    const code = generateCode();
    const sealed = await sealGamble({ ...base, pick: "loss", code });
    expect(await openGamble({ ...base, code: code.toLowerCase().replace("-", " "), sealed })).toBe("loss");
  });
  it("refuses a wrong code, another match or team, and altered data", async () => {
    const sealed = await sealGamble({ ...base, pick: "win", code: "K7QM-4XPT" });
    const other = await sealGamble({ ...base, pick: "loss", code: "K7QM-4XPT" });
    const code = "K7QM-4XPT";
    expect(await openGamble({ ...base, code: "K7QM-4XPV", sealed })).toBeNull();
    expect(await openGamble({ matchId: 3, teamId: 4, code, sealed })).toBeNull();
    expect(await openGamble({ matchId: 1, teamId: 5, code, sealed })).toBeNull();
    expect(await openGamble({ ...base, code, sealed: { ...sealed, commitment: other.commitment } })).toBeNull();
    expect(await openGamble({ ...base, code, sealed: { ...sealed, ciphertext: other.ciphertext } })).toBeNull();
  });
  it("hides the pick length and never repeats output", async () => {
    const [a, b] = await Promise.all((["win", "loss"] as const).map((pick) => sealGamble({ ...base, pick, code: "K7QM-4XPT" })));
    expect(a!.ciphertext.length).toBe(b!.ciphertext.length);
    expect(a!.salt).not.toBe(b!.salt);
  });
  it("normalises look-alikes and rejects junk", () => {
    expect(normaliseCode("oil0-0000")).toBe("01100000");
    expect(normaliseCode("K7QM4XP")).toBeNull();
    expect(normaliseCode("K7QM-4XP!")).toBeNull();
  });
});
