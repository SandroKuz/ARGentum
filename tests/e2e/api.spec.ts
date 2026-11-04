/**
 * API contract tests — hit the Express backend directly.
 * These run fast (no browser rendering) and cover the critical
 * endpoints: health, catalog, AR views, seller referrals.
 */
import { test, expect } from "@playwright/test";

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

test.describe("Health", () => {
  test("GET /api/health returns ok=true", async ({ request }) => {
    const resp = await request.get("/api/health");
    expect(resp.ok()).toBeTruthy();
    const body = await resp.json();
    expect(body.ok).toBe(true);
    expect(typeof body.uptime).toBe("number");
  });
});

test.describe("Catalog API", () => {
  test("GET /api/products?category=entrance returns array", async ({ request }) => {
    const resp = await request.get("/api/products?category=entrance");
    expect(resp.ok()).toBeTruthy();
    const body = await resp.json();
    expect(Array.isArray(body)).toBe(true);
  });

  test("GET /api/products?category=interior returns array", async ({ request }) => {
    const resp = await request.get("/api/products?category=interior");
    expect(resp.ok()).toBeTruthy();
    const body = await resp.json();
    expect(Array.isArray(body)).toBe(true);
  });

  test("GET /api/manufacturers?category=entrance returns array", async ({ request }) => {
    const resp = await request.get("/api/manufacturers?category=entrance");
    expect(resp.ok()).toBeTruthy();
    const body = await resp.json();
    expect(Array.isArray(body)).toBe(true);
  });
});

test.describe("Auth API", () => {
  test("POST /api/auth/register requires consent", async ({ request }) => {
    const resp = await request.post("/api/auth/register", {
      data: { email: `nc-${uid()}@test.com`, password: "testpass123", consent: false },
    });
    expect(resp.status()).toBe(422);
    const body = await resp.json();
    expect(body.error).toContain("99-З");
  });

  test("POST /api/auth/register rejects short password", async ({ request }) => {
    const resp = await request.post("/api/auth/register", {
      data: { email: `short-${uid()}@test.com`, password: "abc", consent: true },
    });
    expect(resp.status()).toBe(422);
  });

  test("POST /api/auth/register rejects invalid email", async ({ request }) => {
    const resp = await request.post("/api/auth/register", {
      data: { email: "not-an-email", password: "testpass123", consent: true },
    });
    expect(resp.status()).toBe(422);
  });

  test("POST /api/auth/login rejects wrong credentials with 401", async ({ request }) => {
    const resp = await request.post("/api/auth/login", {
      data: { email: `ghost-${uid()}@test.com`, password: "whatever123" },
    });
    expect(resp.status()).toBe(401);
    const body = await resp.json();
    expect(body.error).toBe("Неверная почта или пароль");
  });

  test("full register → me → logout → me cycle", async ({ request }) => {
    const email = `cycle-${uid()}@test.com`;

    // Register
    const reg = await request.post("/api/auth/register", {
      data: { email, password: "testpass123", consent: true },
    });
    expect(reg.status()).toBe(200);
    const { token, user } = await reg.json();
    expect(token).toBeTruthy();
    expect(user.email).toBe(email);
    expect(user.password_hash).toBeUndefined();

    // /me with Bearer token
    const me = await request.get("/api/auth/me", {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(me.status()).toBe(200);

    // Logout
    const lo = await request.post("/api/auth/logout");
    expect(lo.ok()).toBeTruthy();

    // /me after logout (cookie gone, no token) → 401
    const mePub = await request.get("/api/auth/me");
    expect(mePub.status()).toBe(401);
  });
});

test.describe("AR views API", () => {
  test("POST /api/referral-bonus requires auth", async ({ request }) => {
    const resp = await request.post("/api/referral-bonus");
    expect(resp.status()).toBe(401);
  });

  test("authenticated user can record AR view", async ({ request }) => {
    const email = `ar-${uid()}@test.com`;
    const reg = await request.post("/api/auth/register", {
      data: { email, password: "testpass123", consent: true },
    });
    const { token } = await reg.json();

    const resp = await request.post("/api/ar-view", {
      data: { model_id: 1 },
      headers: { Authorization: `Bearer ${token}` },
    });
    // 200 or quota error — just not a server crash
    expect(resp.status()).toBeLessThan(500);
  });
});
