import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 30_000,
  retries: process.env.CI ? 2 : 0,
  // Serial workers in CI avoid SQLite/DB race conditions and make failures reproducible
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",

  use: {
    baseURL: "http://localhost:3000",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },

  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "Mobile Safari",
      use: { ...devices["iPhone 14"] },
    },
  ],

  // In CI we pre-build and run with NODE_ENV=production so the server serves
  // static dist/ instead of invoking the slow Vite middleware cold-compile.
  // Locally we use the default `npm run dev` (Vite middleware, HMR).
  webServer: {
    command: "npx tsx server.ts",
    url: "http://localhost:3000/api/health",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      DATABASE_URL: "playwright-test.db",
      JWT_SECRET: "playwright-test-secret",
      DISABLE_RATE_LIMIT: "1",
      ...(process.env.CI ? { NODE_ENV: "production" } : {}),
    },
  },
});
