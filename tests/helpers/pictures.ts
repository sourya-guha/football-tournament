/** Files that start like the real thing. The server looks at the first bytes, not at the name or declared type. */
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0]);
export const jpeg = (bytes = 100) => new Blob([JPEG, new Uint8Array(bytes - JPEG.length)], { type: "image/jpeg" });
