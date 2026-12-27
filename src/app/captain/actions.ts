"use server";

import { getUser } from "@/lib/server/auth";
import { myGamble } from "@/lib/server/gambles";
import { removePlayer, removePlayerPhoto, savePlayer, uploadPlayerPhoto } from "@/lib/server/players";

export async function myGambleAction() {
  return myGamble(await getUser());
}

export async function savePlayerAction(input: Parameters<typeof savePlayer>[1]) {
  return savePlayer(await getUser(), input);
}

export async function removePlayerAction(input: { playerId: string }) {
  return removePlayer(await getUser(), input);
}

export async function uploadPhotoAction(form: FormData) {
  return uploadPlayerPhoto(await getUser(), { playerId: String(form.get("playerId")), file: form.get("file") as Blob });
}

export async function removePhotoAction(input: { playerId: string }) {
  return removePlayerPhoto(await getUser(), input);
}
