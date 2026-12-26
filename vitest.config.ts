import path from "node:path";
import { defineConfig } from "vitest/config";

const alias = {
  "@": path.resolve("src"),
  // `server-only` throws outside a React server build; tests run server code directly.
  "server-only": path.resolve("tests/helpers/empty.ts"),
};

export default defineConfig({
  test: {
    projects: [
      { resolve: { alias }, test: { name: "unit", include: ["tests/unit/**/*.test.{ts,tsx}"] } },
      {
        resolve: { alias },
        test: { name: "db", include: ["tests/db/**/*.test.ts"], fileParallelism: false, testTimeout: 20_000, hookTimeout: 30_000 },
      },
    ],
  },
});
