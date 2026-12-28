/** Reads the first bytes, because a file name or declared type can lie. */
export function imageType(b: Uint8Array): { ext: string; mime: string } | null {
  const starts = (offset: number, ...bytes: number[]) => bytes.every((x, i) => b[offset + i] === x);
  if (starts(0, 0xff, 0xd8, 0xff)) return { ext: "jpg", mime: "image/jpeg" };
  if (starts(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return { ext: "png", mime: "image/png" };
  if (starts(0, 0x52, 0x49, 0x46, 0x46) && starts(8, 0x57, 0x45, 0x42, 0x50)) return { ext: "webp", mime: "image/webp" };
  return null;
}
