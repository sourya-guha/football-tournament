import { existsSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

// Git worktrees in .claude/worktrees/<name> share the main checkout's node_modules.
const root = path.resolve(existsSync("node_modules/next") ? "." : "../../..");

const nextConfig: NextConfig = {
  turbopack: { root },
  allowedDevOrigins: ["127.0.0.1"],
  experimental: { serverActions: { bodySizeLimit: "3mb" } },
};

export default nextConfig;
