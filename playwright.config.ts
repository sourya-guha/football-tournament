import { defineConfig, devices } from "@playwright/test";
import { CATCHER_ENV } from "./tests/helpers/mail-catcher";

const port = Number(process.env.PORT ?? 3101);
const baseURL = `http://127.0.0.1:${port}`;

// One worker: there is one shared test database and only one match can be live.
export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  timeout: 60_000,
  reporter: [["list"]],
  use: { baseURL, trace: "retain-on-failure" },
  projects: [
    { name: "laptop", use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 768 } } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: { command: `next dev -p ${port}`, url: baseURL, reuseExistingServer: true, timeout: 120_000, env: { ...CATCHER_ENV, SITE_URL: baseURL } },
});
