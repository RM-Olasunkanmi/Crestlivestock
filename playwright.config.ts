import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/e2e", fullyParallel: false, workers: 1, timeout: 60000,
  use: { baseURL: "http://127.0.0.1:3100", trace: "retain-on-failure" },
  projects: [
    { name: "mobile-375", testMatch: "population.spec.ts", use: { viewport: { width:375,height:812 } } },
    { name: "tablet", testMatch: "population.spec.ts", use: { viewport: { width:768,height:1024 } } },
    { name: "desktop", testMatch: "population.spec.ts", use: { viewport: { width:1440,height:900 } } },
    { name: "large-desktop", testMatch: "population.spec.ts", use: { viewport: { width:1920,height:1080 } } },
    { name: "restart", testMatch: "restart.spec.ts", use: { viewport: { width:375,height:812 } } },
    { name: "auth", testMatch: "auth.spec.ts", use: { viewport: { width:375,height:812 } } },
    { name: "tasks", testMatch: "tasks.spec.ts", use: { viewport: { width:375,height:812 } } },
    { name: "expansion", testMatch: "expansion.spec.ts", use: { viewport: { width:375,height:812 } } },
    { name: "spatial", testMatch: "spatial.spec.ts", use: { viewport: { width:375,height:812 } } },
    { name: "onboarding", testMatch: "onboarding.spec.ts", use: { viewport: { width:375,height:812 } } },
    { name: "marketplace-mobile", testMatch: "marketplace.spec.ts", use: { viewport: { width:375,height:812 } } },
    { name: "marketplace-desktop", testMatch: "marketplace.spec.ts", use: { viewport: { width:1440,height:900 } } },
    { name: "farm-context", testMatch: "farm-context.spec.ts", use: { viewport: { width:1440,height:900 } } },
  ],
  webServer: {
    command: "npx tsx scripts/e2e-server.ts", url: "http://127.0.0.1:3100", reuseExistingServer: false, timeout: 120000,
  },
});
