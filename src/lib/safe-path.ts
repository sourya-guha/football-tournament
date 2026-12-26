/** A path on this site, or the fallback. Stops login links from sending people to another website. */
export function safePath(path: string | null | undefined, fallback = "/"): string {
  if (!path || !path.startsWith("/")) return fallback;
  const base = "http://internal.invalid";
  try {
    const url = new URL(path, base);
    return url.origin === base ? url.pathname + url.search : fallback;
  } catch {
    return fallback;
  }
}
