---
name: "playwright-pro"
description: "Production-grade Playwright testing toolkit. Use when the user mentions Playwright tests, end-to-end testing, browser automation, fixing flaky tests, test migration, or CI/CD testing. Generate tests, fix flaky failures, migrate from Cypress/Selenium."
---

# Playwright Pro

Production-grade Playwright testing toolkit.

## Commands

| Command | What it does |
|---|---|
| `/pw:init` | Set up Playwright — detects framework, generates config, CI, first test |
| `/pw:generate <spec>` | Generate tests from user story, URL, or component |
| `/pw:review` | Review tests for anti-patterns and coverage gaps |
| `/pw:fix <test>` | Diagnose and fix failing or flaky tests |
| `/pw:migrate` | Migrate from Cypress or Selenium to Playwright |
| `/pw:coverage` | Analyze what's tested vs. what's missing |

## Quick Start

```
1. /pw:init          → scaffold config, CI pipeline, first smoke test
2. /pw:generate      → generate tests from spec or URL
3. /pw:review        → validate quality, flag anti-patterns  ← always run after generate
4. /pw:fix <test>    → diagnose and repair failing/flaky tests
```

## Golden Rules

1. `getByRole()` over CSS/XPath — resilient to markup changes
2. Never `page.waitForTimeout()` — use web-first assertions
3. `expect(locator)` auto-retries; `expect(await locator.textContent())` does not
4. Isolate every test — no shared state between tests
5. `baseURL` in config — zero hardcoded URLs
6. Retries: `2` in CI, `0` locally
7. Traces: `'on-first-retry'`
8. Fixtures over globals — `test.extend()` for shared state
9. One behavior per test
10. Mock external services only — never mock your own app

## Locator Priority

```
1. getByRole()        — buttons, links, headings, form elements
2. getByLabel()       — form fields with labels
3. getByText()        — non-interactive text
4. getByPlaceholder() — inputs with placeholder
5. getByTestId()      — when no semantic option exists
6. page.locator()     — CSS/XPath as last resort
```

## ARGentum Test Priorities

Critical paths to test:
1. Registration → login → auth guard (JWT cookie)
2. Catalog load → product card → AR button tap
3. AR view quota increment (POST /api/ar-views)
4. Seller dashboard → referral link copy
5. Wishlist add/remove (auth required)

```bash
# Run all tests
npx playwright test

# Run single spec headed (debug mode)
npx playwright test tests/auth.spec.ts --headed

# Show trace for failed test
npx playwright show-trace test-results/**/trace.zip
```

## Playwright Config for ARGentum

```typescript
// playwright.config.ts
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  retries: process.env.CI ? 2 : 0,
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'on-first-retry',
  },
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
  },
});
```

Note: This config was the source of CI failure "Process from config.webServer was not able to start" 
in older CI runs. The webServer command needs the server to start successfully before tests run.
For CI, ensure JWT_SECRET env var is set.

## Common Flaky Test Fixes

```typescript
// WRONG: waitForTimeout
await page.waitForTimeout(2000);
await page.click('#submit');

// RIGHT: wait for element state
await expect(page.getByRole('button', { name: 'Submit' })).toBeEnabled();
await page.getByRole('button', { name: 'Submit' }).click();

// WRONG: getByCSS
page.locator('input[type="password"]')

// RIGHT: getByLabel
page.getByLabel('Password')
```
