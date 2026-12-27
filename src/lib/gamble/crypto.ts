/**
 * Sealed gambles (DESIGN.md section 13). Server only: the key must never reach a browser or the database,
 * or whoever reads it could open every gamble early.
 */
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import type { Pick } from "@/lib/types";

export interface SealedGamble {
  ciphertext: string;
  salt: string;
  iv: string;
}
interface Place { matchId: number; teamId: number; key: Buffer }

const TAG = 16;
const context = (p: Place) => Buffer.from(`bbc-gamble-v2|${p.matchId}|${p.teamId}`);
const keyFor = (p: Place, salt: Buffer) => Buffer.from(hkdfSync("sha256", p.key, salt, context(p), 32));

/** GAMBLE_KEY: 32 random bytes in base64. */
export function gambleKey(): Buffer {
  const key = Buffer.from(process.env.GAMBLE_KEY ?? "", "base64");
  if (key.length !== 32) throw new Error("GAMBLE_KEY is missing or not 32 bytes");
  return key;
}

export function sealGamble(place: Place, pick: Pick): SealedGamble {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFor(place, salt), iv).setAAD(context(place));
  // One letter, so win and loss encrypt to the same length.
  const sealed = Buffer.concat([cipher.update(pick === "win" ? "W" : "L"), cipher.final(), cipher.getAuthTag()]);
  return { ciphertext: sealed.toString("base64"), salt: salt.toString("base64"), iv: iv.toString("base64") };
}

/** The pick, or null when the key is another one or anything was altered. */
export function openGamble(place: Place, sealed: SealedGamble): Pick | null {
  try {
    const data = Buffer.from(sealed.ciphertext, "base64");
    const decipher = createDecipheriv("aes-256-gcm", keyFor(place, Buffer.from(sealed.salt, "base64")), Buffer.from(sealed.iv, "base64"), { authTagLength: TAG })
      .setAAD(context(place)).setAuthTag(data.subarray(-TAG));
    const letter = Buffer.concat([decipher.update(data.subarray(0, -TAG)), decipher.final()]).toString();
    return letter === "W" ? "win" : letter === "L" ? "loss" : null;
  } catch {
    return null;
  }
}
