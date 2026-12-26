"use server";

import { redirect } from "next/navigation";
import { authClient } from "@/lib/server/auth";

export async function logOut() {
  await (await authClient()).auth.signOut({ scope: "local" });
  redirect("/");
}
