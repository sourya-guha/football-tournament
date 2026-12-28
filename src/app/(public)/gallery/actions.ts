"use server";

import type { GalleryPhoto } from "@/lib/types";
import { getUser } from "@/lib/server/auth";
import { attempt, type ServerResult } from "@/lib/server/errors";
import { addPicture, deletePicture, editCaption } from "@/lib/server/gallery";

async function asUser<T>(work: (user: Awaited<ReturnType<typeof getUser>>) => Promise<ServerResult<T>>): Promise<ServerResult<T>> {
  const user = await attempt(getUser);
  return user.ok ? work(user.data) : user;
}

export async function addPictureAction(form: FormData): Promise<ServerResult<GalleryPhoto>> {
  const text = (name: string) => String(form.get(name) ?? "");
  return asUser((user) => addPicture(user, {
    id: text("id"), caption: text("caption"), width: text("width"), height: text("height"),
    small: form.get("small") as Blob, large: form.get("large") as Blob,
  }));
}
export async function editCaptionAction(input: Parameters<typeof editCaption>[1]): Promise<ServerResult<GalleryPhoto>> {
  return asUser((user) => editCaption(user, input));
}
export async function deletePictureAction(input: Parameters<typeof deletePicture>[1]): Promise<ServerResult> {
  return asUser((user) => deletePicture(user, input));
}
