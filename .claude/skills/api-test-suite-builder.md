---
name: "api-test-suite-builder"
description: "Use when the user asks to add or expand HTTP API tests for Express routes — contract tests, auth flow, validation, rate-limit checks. Project-specific to ARdesign (Express + better-sqlite3 + JWT, Playwright API spec at tests/e2e/api.spec.ts)."
---

# API Test Suite Builder (ARdesign)

**Tier:** POWERFUL
**Category:** Engineering / QA
**Stack:** Playwright `request` fixture, Express, JWT cookies, better-sqlite3

## When to use
- A new route is added → write contract tests before merging
- A bug came from the API (wrong status, schema mismatch, leaked field)
- Refactoring routes — pin behavior with tests first
- Coverage gap — auditing routes without tests

## Reference files
- `tests/e2e/api.spec.ts` — existing Playwright API contract tests
- `playwright.config.ts` — boots Express via `webServer.command`
- `routes/_types.ts` — `RouteDeps`, `AuthRequest`, response shapes
- `lib/validate.ts` — Zod schemas (mirror in tests for negative cases)
- `scripts/api-test.py` — Python smoke tests (29 tests)

## Test template

```ts
import { test, expect } from "@playwright/test";

test.describe("/api/<resource>", () => {
  let token: string;

  test.beforeAll(async ({ request }) => {
    const res = await request.post("/api/auth/register", {
      data: { email: `t${Date.now()}@test.by`, password: "Passw0rd!", consent: true },
    });
    token = (await res.json()).token;
  });

  test("GET returns 200 + valid shape", async ({ request }) => {
    const res = await request.get("/api/<resource>", {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ /* expected shape */ });
  });

  test("422 on invalid input", async ({ request }) => {
    const res = await request.post("/api/<resource>", {
      headers: { Authorization: `Bearer ${token}` },
      data: { /* invalid */ },
    });
    expect(res.status()).toBe(422);
  });

  test("401 without auth", async ({ request }) => {
    const res = await request.post("/api/<resource>", { data: {} });
    expect(res.status()).toBe(401);
  });

  test("rate limit kicks in", async ({ request }) => {
    // Skip in DISABLE_RATE_LIMIT=1 mode
    test.skip(process.env.DISABLE_RATE_LIMIT === "1");
    const promises = Array.from({ length: 100 }, () =>
      request.post("/api/<resource>", { headers: { Authorization: `Bearer ${token}` }, data: {} })
    );
    const results = await Promise.all(promises);
    expect(results.some((r) => r.status() === 429)).toBe(true);
  });
});
```

## Mandatory matrix per route

| Test | Why |
|---|---|
| Happy path 200 + shape match | Contract pin |
| 401 without auth (mutation routes) | Auth gate |
| 403 if wrong role | Authorization gate |
| 422 on invalid Zod input | Validation works |
| 404 on missing/bad ID | parseId behavior |
| 429 under burst (when not DISABLE_RATE_LIMIT) | Rate limit works |
| No SQL injection via params | Prepared statements verified |
| No leaked fields (password_hash, JWT_SECRET) | Response sanitization |

## Belarus-specific cases
- Register without `consent: true` → 422 (99-З requirement)
- Email with Cyrillic local-part → reject or normalize consistently
- Price field accepts BYN with kopeck precision (2 decimals max)

## Checklist before merging tests
- [ ] Test isolated DB: `DATABASE_URL=playwright-test.db`
- [ ] Each spec creates its own user (no shared state)
- [ ] `DISABLE_RATE_LIMIT=1` set unless explicitly testing limits
- [ ] No leaking timeouts (tests <30s)
- [ ] CI green: `npx playwright test tests/e2e/api.spec.ts --project=chromium`

## Output
Add tests to `tests/e2e/api.spec.ts`. Report routes still untested, prioritized by blast radius (auth/payments/admin first, read-only catalog last).
