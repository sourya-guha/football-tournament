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
  poweredByHeader: false,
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
    { source: "/media/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=604800" }] },
  ],
};

export default nextConfig;
