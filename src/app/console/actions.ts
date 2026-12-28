"use server";

import { after } from "next/server";
import { requireRole, type AppUser } from "@/lib/server/auth";
import { backUpIfDue } from "@/lib/server/backups";
import { attempt, type ServerResult } from "@/lib/server/errors";
import { openGambles } from "@/lib/server/gambles";
import { setBreak, setDelay, setHalfLength, setLineup, setWalkover, startMatch, undoMatch } from "@/lib/server/matches";
import { savePlayer } from "@/lib/server/players";
import type { LineupEntry, Match, Player } from "@/lib/types";

// Only changes that need a connection. Everything that may happen offline goes through /console/sync.

async function asAdmin<T>(work: (user: AppUser) => Promise<ServerResult<T>>): Promise<ServerResult<T>> {
  const user = await attempt(() => requireRole("admin"));
  return user.ok ? work(user.data) : user;
}
type Input<F extends (user: never, input: never) => unknown> = Parameters<F>[1];

export async function startMatchAction(input: Input<typeof startMatch>): Promise<ServerResult<Match>> {
  after(backUpIfDue); // catches up if the one after the last match failed
  return asAdmin((user) => startMatch(user, input));
}
export async function openGamblesAction(input: Input<typeof openGambles>): Promise<ServerResult> {
  return asAdmin((user) => openGambles(user, input));
}
export async function undoMatchAction(input: Input<typeof undoMatch>): Promise<ServerResult<Match>> {
  return asAdmin((user) => undoMatch(user, input));
}
export async function walkoverAction(input: Input<typeof setWalkover>): Promise<ServerResult<Match>> {
  after(backUpIfDue);
  return asAdmin((user) => setWalkover(user, input));
}
export async function delayAction(input: Input<typeof setDelay>): Promise<ServerResult<Match>> {
  return asAdmin((user) => setDelay(user, input));
}
export async function breakAction(input: Input<typeof setBreak>): Promise<ServerResult<Match>> {
  return asAdmin((user) => setBreak(user, input));
}
export async function halfLengthAction(input: Input<typeof setHalfLength>): Promise<ServerResult<Match>> {
  return asAdmin((user) => setHalfLength(user, input));
}
export async function lineupAction(input: Input<typeof setLineup>): Promise<ServerResult<LineupEntry[]>> {
  return asAdmin((user) => setLineup(user, input));
}
export async function addPlayerAction(input: Input<typeof savePlayer>): Promise<ServerResult<Player>> {
  return asAdmin((user) => savePlayer(user, { ...input, id: undefined }));
}
