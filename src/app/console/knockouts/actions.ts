"use server";

import { revalidatePath } from "next/cache";
import { getUser } from "@/lib/server/auth";
import { confirmTopFour, settleTie } from "@/lib/server/knockouts";

export async function confirmTopFourAction() {
  const result = await confirmTopFour(await getUser());
  revalidatePath("/console/knockouts");
  return result.ok ? { ok: true as const } : { ok: false as const, error: result.error };
}

export async function settleTieAction(winningOrder: number[]) {
  const result = await settleTie(await getUser(), { winningOrder });
  revalidatePath("/console/knockouts");
  return result.ok ? { ok: true as const } : { ok: false as const, error: result.error };
}
