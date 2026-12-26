/**
 * Keeps the captain's own gamble codes on this device. Never send what is stored here to the server.
 *
 * Save the code before sending the sealed gamble, so a lost answer cannot lose it. Each code is kept
 * with its ciphertext: if a replacement never reaches the server, the earlier code is still found, and
 * a code is never shown for a gamble it does not open.
 */
interface SavedCode {
  ciphertext: string;
  code: string;
}

/** Enough that failed attempts to change a gamble do not push out the code that still counts. */
const MAX_SAVED = 20;

const keyFor = (matchId: number, teamId: number) => `bbc-gamble-code:${matchId}:${teamId}`;

function read(key: string): SavedCode[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (!Array.isArray(saved)) return [];
    return saved.filter((s): s is SavedCode => typeof s?.ciphertext === "string" && typeof s?.code === "string");
  } catch {
    return [];
  }
}

/** The code for the gamble the server currently holds, or null if this device does not have it. */
export function getCode(matchId: number, teamId: number, ciphertext: string): string | null {
  return read(keyFor(matchId, teamId)).find((s) => s.ciphertext === ciphertext)?.code ?? null;
}

/** Returns false if the code could not be kept: the captain must then write it down. */
export function saveCode(matchId: number, teamId: number, saved: SavedCode): boolean {
  const key = keyFor(matchId, teamId);
  const others = read(key).filter((s) => s.ciphertext !== saved.ciphertext);
  const { ciphertext, code } = saved;
  try {
    localStorage.setItem(key, JSON.stringify([{ ciphertext, code }, ...others].slice(0, MAX_SAVED)));
    return true;
  } catch {
    return false;
  }
}

/** Forgets every code for this match and team. */
export function removeCode(matchId: number, teamId: number): void {
  try {
    localStorage.removeItem(keyFor(matchId, teamId));
  } catch {
    // Storage is unavailable, so nothing was kept.
  }
}
