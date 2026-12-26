/**
 * Sealed gambles (DESIGN.md section 13). Runs in the browser to seal and on the server to open.
 * The code must never be sent before half time, logged or stored on the server.
 */
import type { Pick } from "@/lib/types";

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // Crockford base32: no I, L, O or U
const ROUNDS = 600_000;
const enc = new TextEncoder();

export interface SealedGamble {
  ciphertext: string;
  salt: string;
  iv: string;
  commitment: string;
}

const toB64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));
const context = (matchId: number, teamId: number) => enc.encode(`bbc-gamble-v1|${matchId}|${teamId}`);

/** 40 random bits, shown as XXXX-XXXX. */
export function generateCode(): string {
  const s = Array.from(random(8), (b) => ALPHABET[b & 31]).join("");
  return `${s.slice(0, 4)}-${s.slice(4)}`;
}

/** Accepts lower case, spaces, a missing dash and look-alike letters. Returns null if it cannot be a code. */
export function normaliseCode(input: string): string | null {
  const s = input.toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  return s.length === 8 && [...s].every((c) => ALPHABET.includes(c)) ? s : null;
}

async function deriveKey(code: string, salt: Uint8Array<ArrayBuffer>) {
  const base = await crypto.subtle.importKey("raw", enc.encode(code), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: ROUNDS },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

async function commit(matchId: number, teamId: number, pick: Pick, nonce: string) {
  const data = enc.encode(`bbc-gamble-v1|${matchId}|${teamId}|${pick}|${nonce}`);
  return toB64(new Uint8Array(await crypto.subtle.digest("SHA-256", data)));
}

export async function sealGamble(input: { matchId: number; teamId: number; pick: Pick; code: string }): Promise<SealedGamble> {
  const code = normaliseCode(input.code);
  if (!code) throw new Error("Invalid gamble code");
  const { matchId, teamId, pick } = input;
  const salt = random(16);
  const iv = random(12);
  const nonce = toB64(random(16));
  // One letter for the pick, so win and loss encrypt to the same length.
  const plain = enc.encode(`${pick === "win" ? "W" : "L"}${nonce}`);
  const key = await deriveKey(code, salt);
  const sealed = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: context(matchId, teamId) }, key, plain);
  return {
    ciphertext: toB64(new Uint8Array(sealed)),
    salt: toB64(salt),
    iv: toB64(iv),
    commitment: await commit(matchId, teamId, pick, nonce),
  };
}

/** Returns the pick, or null when the code is wrong or anything was altered. */
export async function openGamble(input: { matchId: number; teamId: number; code: string; sealed: SealedGamble }): Promise<Pick | null> {
  const code = normaliseCode(input.code);
  if (!code) return null;
  const { matchId, teamId, sealed } = input;
  try {
    const key = await deriveKey(code, fromB64(sealed.salt));
    const plain = new TextDecoder().decode(
      await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: fromB64(sealed.iv), additionalData: context(matchId, teamId) },
        key,
        fromB64(sealed.ciphertext),
      ),
    );
    const pick: Pick | null = plain[0] === "W" ? "win" : plain[0] === "L" ? "loss" : null;
    if (!pick) return null;
    return (await commit(matchId, teamId, pick, plain.slice(1))) === sealed.commitment ? pick : null;
  } catch {
    return null;
  }
}
