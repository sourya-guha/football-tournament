/** A path on this site, or the fallback. Stops login links from sending people to another website. */
export function safePath(path: string | null | undefined, fallback = "/"): string {
  if (!path || !path.startsWith("/")) return fallback;
  const base = "http://internal.invalid";
  try {
    const url = new URL(path, base);
    // "/.//evil.com" stays on this origin but tidies up to "//evil.com", which is another website.
    return url.origin === base && !url.pathname.startsWith("//") ? url.pathname + url.search : fallback;
  } catch {
    return fallback;
  }
}
