import { defineConfig, devices } from "@playwright/test";

const TEST_SERVER_ENV = {
  NODE_ENV: "test",
  PORT: "3000",
  HOST: "127.0.0.1",
  JWT_SECRET: "test-secret-for-ci-only-64-chars-padding-1234567890abcdef",
  DATABASE_URL: "playwright-test.db",
  // Required for webhook HMAC tests — without it webhook accepts everything
  BEPAID_SHOP_KEY: "test-bepaid-key-for-ci",
  DISABLE_RATE_LIMIT: "1",
  // CI runs the server with NODE_ENV=production to test the prod path,
  // which means the strict env-var guards in server.ts fire — supply them.
  ALLOWED_ORIGINS: "http://127.0.0.1:3000,http://localhost:3000",
  APP_URL: "http://127.0.0.1:3000",
  API_URL: "http://127.0.0.1:3000",
  // CI runs the prod-mode server over plain HTTP (127.0.0.1). Without this,
  // cookieOpts would set Secure → Playwright's HTTP client drops the sid
  // cookie on follow-up requests → /logout breaks. See server.ts cookieOpts.
  COOKIE_SECURE: "0",
  ...(process.env.CI ? { NODE_ENV: "production" } : {}),
};

export default defineConfig({
  testDir: "./tests",
  timeout: 30_000,
  retries: process.env.CI ? 2 : 0,
  // Serial workers in CI avoid SQLite/DB race conditions and make failures reproducible
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",

  use: {
    baseURL: process.env.BASE_URL ?? "http://127.0.0.1:3000",
    extraHTTPHeaders: {
      Accept: "application/json",
    },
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

  // Always start a dedicated test server on 127.0.0.1 (avoids IPv6 EAFNOSUPPORT)
  webServer: {
    command: "npx tsx server.ts",
    url: "http://127.0.0.1:3000/api/products",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: TEST_SERVER_ENV,
  },
});
