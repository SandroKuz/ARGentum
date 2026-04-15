import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  timeout: 20_000,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? "github" : "list",

  use: {
    baseURL: process.env.BASE_URL ?? "http://localhost:3000",
    extraHTTPHeaders: {
      Accept: "application/json",
    },
  },

  // Run API server before tests in CI
  webServer: process.env.CI
    ? {
        command: "npx tsx server.ts",
        url: "http://localhost:3000/api/products",
        reuseExistingServer: false,
        timeout: 30_000,
        env: {
          NODE_ENV: "test",
          PORT: "3000",
          JWT_SECRET: "test-secret-for-ci-only-64-chars-padding-1234567890abcdef",
        },
      }
    : undefined,
});
