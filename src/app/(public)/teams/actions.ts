"use server";

import { getUser } from "@/lib/server/auth";
import { attempt, type ServerResult } from "@/lib/server/errors";
import { setPosterHidden } from "@/lib/server/posters";

export async function setPosterHiddenAction(input: Parameters<typeof setPosterHidden>[1]): Promise<ServerResult> {
  const user = await attempt(getUser);
  return user.ok ? setPosterHidden(user.data, input) : user;
}
