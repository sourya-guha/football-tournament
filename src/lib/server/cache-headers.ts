/** For public JSON that every viewer polls. Browsers always ask; Vercel's cache answers for about 2 seconds. */
export const PUBLIC_CACHE = {
  "Cache-Control": "public, max-age=0, must-revalidate",
  "Vercel-CDN-Cache-Control": "max-age=2, stale-while-revalidate=3",
};
export const NO_CACHE = { "Cache-Control": "no-store" };
