"use server";

import { requireRole, type AppUser } from "@/lib/server/auth";
import { attempt, type ServerResult } from "@/lib/server/errors";
import { openGambles } from "@/lib/server/gambles";
import { setBreak, setDelay, setHalfLength, setLineup, setWalkover, startMatch, undoMatch } from "@/lib/server/matches";
import { savePlayer } from "@/lib/server/players";
import type { LineupEntry, Match, Player } from "@/lib/types";

// Only changes that need a connection. Everything that may happen offline goes through /console/sync.

async function asOrganizer<T>(work: (user: AppUser) => Promise<ServerResult<T>>): Promise<ServerResult<T>> {
  const user = await attempt(() => requireRole("organizer"));
  return user.ok ? work(user.data) : user;
}
type Input<F extends (user: never, input: never) => unknown> = Parameters<F>[1];

export async function startMatchAction(input: Input<typeof startMatch>): Promise<ServerResult<Match>> {
  return asOrganizer((user) => startMatch(user, input));
}
export async function openGamblesAction(input: Input<typeof openGambles>): Promise<ServerResult> {
  return asOrganizer((user) => openGambles(user, input));
}
export async function undoMatchAction(input: Input<typeof undoMatch>): Promise<ServerResult<Match>> {
  return asOrganizer((user) => undoMatch(user, input));
}
export async function walkoverAction(input: Input<typeof setWalkover>): Promise<ServerResult<Match>> {
  return asOrganizer((user) => setWalkover(user, input));
}
export async function delayAction(input: Input<typeof setDelay>): Promise<ServerResult<Match>> {
  return asOrganizer((user) => setDelay(user, input));
}
export async function breakAction(input: Input<typeof setBreak>): Promise<ServerResult<Match>> {
  return asOrganizer((user) => setBreak(user, input));
}
export async function halfLengthAction(input: Input<typeof setHalfLength>): Promise<ServerResult<Match>> {
  return asOrganizer((user) => setHalfLength(user, input));
}
export async function lineupAction(input: Input<typeof setLineup>): Promise<ServerResult<LineupEntry[]>> {
  return asOrganizer((user) => setLineup(user, input));
}
export async function addPlayerAction(input: Input<typeof savePlayer>): Promise<ServerResult<Player>> {
  return asOrganizer((user) => savePlayer(user, { ...input, id: undefined }));
}
