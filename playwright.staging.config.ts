import { defineConfig } from "@playwright/test";

if (process.env.CREST_HOSTED_E2E !== "true") {
  throw new Error("Hosted Playwright is disabled. Set CREST_HOSTED_E2E=true explicitly to target staging.");
}

export default defineConfig({
  testDir: "tests/e2e-staging",
  fullyParallel: false,
  workers: 1,
  timeout: 40 * 60 * 1000,
  expect: { timeout: 30_000 },
  use: {
    baseURL: "http://127.0.0.1:3200",
    viewport: { width: 390, height: 844 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [{ name: "hosted-chromium", use: { browserName: "chromium" } }],
  webServer: {
    command: "npx tsx --env-file=.env.staging.local scripts/e2e-staging-server.ts",
    url: "http://127.0.0.1:3200/api/health",
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
