import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getCode, removeCode, saveCode } from "@/lib/gamble/code-store";

const old = { ciphertext: "old", code: "K7QM-4XPT" };
const changed = { ciphertext: "new", code: "AAAA-BBBB" };

describe("captain's code store", () => {
  let data: Map<string, string>;
  beforeEach(() => {
    data = new Map();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("returns a code only for the gamble it opens", () => {
    expect(saveCode(1, 4, old)).toBe(true);
    expect(getCode(1, 4, "old")).toBe(old.code);
    expect(getCode(1, 4, "new")).toBeNull();
    expect(getCode(2, 4, "old")).toBeNull();
    expect(getCode(1, 5, "old")).toBeNull();
  });
  it("keeps the earlier code when a change never reached the server", () => {
    saveCode(1, 4, old);
    saveCode(1, 4, changed);
    expect(getCode(1, 4, "old")).toBe(old.code);
    expect(getCode(1, 4, "new")).toBe(changed.code);
  });
  it("forgets on remove", () => {
    saveCode(1, 4, old);
    removeCode(1, 4);
    expect(getCode(1, 4, "old")).toBeNull();
  });
  it("copes with damaged data", () => {
    for (const junk of ["{", "null", '{"a":1}', "[null, 3]"]) {
      data.set("bbc-gamble-code:1:4", junk);
      expect(getCode(1, 4, "old")).toBeNull();
    }
    expect(saveCode(1, 4, old)).toBe(true);
    expect(getCode(1, 4, "old")).toBe(old.code);
  });
  it("copes with blocked or missing storage", () => {
    const blocked = () => {
      throw new Error("blocked");
    };
    for (const storage of [undefined, { getItem: blocked, setItem: blocked, removeItem: blocked }]) {
      vi.stubGlobal("localStorage", storage);
      expect(saveCode(1, 4, old)).toBe(false);
      expect(getCode(1, 4, "old")).toBeNull();
      expect(() => removeCode(1, 4)).not.toThrow();
    }
  });
});
