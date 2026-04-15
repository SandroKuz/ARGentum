import { test, expect } from "@playwright/test";

/**
 * Auth flow: register → me → logout → login → me
 */

const EMAIL = `test-${Date.now()}@ardesign.test`;
const PASSWORD = "TestPass123!";
const BASE = process.env.BASE_URL ?? "http://localhost:3000";

test.describe("Auth flow", () => {
  test("register new user", async ({ request }) => {
    const res = await request.post(`${BASE}/api/auth/register`, {
      data: { email: EMAIL, password: PASSWORD, consent: true },
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.token).toBeTruthy();
    expect(body.user.email).toBe(EMAIL);
    expect(body.user.role).toBe("user");
    expect(body.user.plan).toBe("free");
  });

  test("cannot register same email twice", async ({ request }) => {
    const res = await request.post(`${BASE}/api/auth/register`, {
      data: { email: EMAIL, password: PASSWORD, consent: true },
    });
    expect(res.status()).toBe(409);
  });

  test("login with correct credentials", async ({ request }) => {
    const res = await request.post(`${BASE}/api/auth/login`, {
      data: { email: EMAIL, password: PASSWORD },
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.token).toBeTruthy();
  });

  test("login with wrong password returns 401", async ({ request }) => {
    const res = await request.post(`${BASE}/api/auth/login`, {
      data: { email: EMAIL, password: "WrongPassword!" },
    });
    expect(res.status()).toBe(401);
    const body = await res.json();
    expect(body.error).toMatch(/invalid/i);
  });

  test("GET /api/auth/me requires auth", async ({ request }) => {
    const res = await request.get(`${BASE}/api/auth/me`);
    expect(res.status()).toBe(401);
  });

  test("GET /api/auth/me returns user when authenticated", async ({ request }) => {
    const login = await request.post(`${BASE}/api/auth/login`, {
      data: { email: EMAIL, password: PASSWORD },
    });
    const { token } = await login.json() as { token: string };

    const me = await request.get(`${BASE}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(me.status()).toBe(200);
    const body = await me.json();
    expect(body.user.email).toBe(EMAIL);
  });

  test("register rejects missing consent", async ({ request }) => {
    const res = await request.post(`${BASE}/api/auth/register`, {
      data: { email: `noconsent-${Date.now()}@test.com`, password: PASSWORD },
    });
    expect(res.status()).toBe(422);
  });

  test("register rejects weak password", async ({ request }) => {
    const res = await request.post(`${BASE}/api/auth/register`, {
      data: { email: `weak-${Date.now()}@test.com`, password: "123", consent: true },
    });
    expect(res.status()).toBe(422);
  });
});
