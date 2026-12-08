import { defineConfig, devices } from "@playwright/test"

// Configuration notes:
//
// baseURL comes from PLAYWRIGHT_BASE_URL and defaults to http://localhost:3000.
// In CI we point it at the deployed site (read-only smoke only), so the
// webServer block below only runs locally when LOCAL_WEBSERVER is set, to avoid
// a double-start when a dev server is already up.
//
// Smoke tests live under e2e/smoke and write no data. The gated user-flow spec
// under e2e/user-flow is skipped unless TEST_E2E=1 and the Clerk test
// credentials in .env are set; see docs/TESTING.md.

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000"

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: [
    ["list"],
    ["html", { outputFolder: "playwright-report", open: "never" }],
  ],
  use: {
    baseURL,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: process.env.LOCAL_WEBSERVER
    ? {
        command: "npm run dev",
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      }
    : undefined,
})
