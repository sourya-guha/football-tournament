"use server";

import { getUser } from "@/lib/server/auth";
import { attempt, type ServerResult } from "@/lib/server/errors";
import type { AwardChoice } from "@/components/awards/types";
import { awardChoice, saveAward, withdrawAward } from "@/lib/server/awards";

// Nothing is revalidated here: the match console uses these too, and must not be drawn again from the server.

async function asUser<T>(work: (user: Awaited<ReturnType<typeof getUser>>) => Promise<ServerResult<T>>): Promise<ServerResult<T>> {
  const user = await attempt(getUser);
  return user.ok ? work(user.data) : user;
}

export async function awardChoiceAction(input: Parameters<typeof awardChoice>[1]): Promise<ServerResult<AwardChoice>> {
  return asUser((user) => awardChoice(user, input));
}
export async function saveAwardAction(input: Parameters<typeof saveAward>[1]): Promise<ServerResult> {
  return asUser((user) => saveAward(user, input));
}
export async function withdrawAwardAction(input: Parameters<typeof withdrawAward>[1]): Promise<ServerResult> {
  return asUser((user) => withdrawAward(user, input));
}
