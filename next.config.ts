import { existsSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

// Git worktrees in .claude/worktrees/<name> share the main checkout's node_modules.
const root = path.resolve(existsSync("node_modules/next") ? "." : "../../..");

const nextConfig: NextConfig = {
  turbopack: { root },
  allowedDevOrigins: ["127.0.0.1"],
  experimental: { serverActions: { bodySizeLimit: "3mb" } },
  // In development Next.js prints every action's arguments, and one of them is a gamble code.
  logging: { serverFunctions: false },
  // Sends the title with the page. Streamed after it, the title goes missing for 0.3 s when a page refreshes itself.
  htmlLimitedBots: /.*/,
  // The mail templates are read from disk, which the build can't see by itself.
  outputFileTracingIncludes: { "/api/mail-link": ["./src/mail/*.ejs"] },
  poweredByHeader: false,
  // Photos come by our own address, because Indian phone networks have blocked Supabase's before. Public buckets only.
  rewrites: async () => [
    { source: "/files/:bucket(photos|gallery)/:path*", destination: `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/:bucket/:path*` },
  ],
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        // No other site may put these pages in a frame and trick an organizer into clicking.
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'" },
        { key: "X-Frame-Options", value: "DENY" },
      ],
    },
    // A phone must hear at once when this one changes.
    { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    // A picture that is replaced needs a new name, or phones show the old one for up to a day.
    { source: "/:folder(brand|gallery|organizers|posters|scene|trophies)/:file(.*\\.(?:webp|png|svg))", headers: [{ key: "Cache-Control", value: "public, max-age=86400" }] },
    { source: "/media/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=604800" }] },
  ],
};

export default nextConfig;
