"use server";

import { revalidatePath } from "next/cache";
import { createLogin, setPassword, setRole, setTeamColour } from "@/lib/server/admin";
import { getUser } from "@/lib/server/auth";

export async function setRoleAction(input: Parameters<typeof setRole>[1]) {
  const result = await setRole(await getUser(), input);
  if (result.ok) revalidatePath("/admin");
  return result;
}

export async function setTeamColourAction(input: Parameters<typeof setTeamColour>[1]) {
  const result = await setTeamColour(await getUser(), input);
  if (result.ok) revalidatePath("/admin/colours");
  return result;
}

export async function createLoginAction(input: Parameters<typeof createLogin>[1]) {
  const result = await createLogin(await getUser(), input);
  if (result.ok) revalidatePath("/admin");
  return result;
}

export async function setPasswordAction(input: Parameters<typeof setPassword>[1]) {
  return setPassword(await getUser(), input);
}
