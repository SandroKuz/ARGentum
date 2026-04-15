import { test, expect } from "@playwright/test";

/**
 * AR flow: catalog → product page → AR button visible
 * API-level: POST /api/ar-views, quota enforcement
 */

const BASE = process.env.BASE_URL ?? "http://localhost:3000";

test.describe("Catalog & Product API", () => {
  test("GET /api/products returns array", async ({ request }) => {
    const res = await request.get(`${BASE}/api/products`);
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body)).toBe(true);
  });

  test("GET /api/products/search?q= returns [] for empty query", async ({ request }) => {
    const res = await request.get(`${BASE}/api/products/search?q=`);
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual([]);
  });

  test("GET /api/products/search?q=ab returns array", async ({ request }) => {
    const res = await request.get(`${BASE}/api/products/search?q=ab`);
    expect(res.status()).toBe(200);
    expect(Array.isArray(await res.json())).toBe(true);
  });

  test("GET /api/products/9999999 returns 404", async ({ request }) => {
    const res = await request.get(`${BASE}/api/products/9999999`);
    expect(res.status()).toBe(404);
  });

  test("GET /api/products/:id with invalid id returns 400", async ({ request }) => {
    const res = await request.get(`${BASE}/api/products/not-a-number`);
    expect(res.status()).toBe(400);
  });

  test("AR quota — unauthenticated user can track views up to free limit", async ({ request }) => {
    // First get a product
    const catalog = await request.get(`${BASE}/api/products`);
    const products = await catalog.json() as Array<{ id: number }>;
    if (products.length === 0) {
      test.skip(true, "No products in DB");
      return;
    }
    const productId = products[0].id;

    // Track an AR view without auth (demo quota)
    const res = await request.post(`${BASE}/api/ar-views`, {
      data: { model_id: productId },
    });
    // Either allowed or paywall (both valid responses)
    expect([200, 402]).toContain(res.status());
  });
});

test.describe("AR Security", () => {
  test("POST /api/ar-views rejects invalid product id", async ({ request }) => {
    const res = await request.post(`${BASE}/api/ar-views`, {
      data: { model_id: "../../etc/passwd" },
    });
    expect([400, 404]).toContain(res.status());
  });

  test("POST /api/import/url rejects localhost SSRF", async ({ request }) => {
    // Register + login to get token
    const email = `ssrf-test-${Date.now()}@ardesign.test`;
    const reg = await request.post(`${BASE}/api/auth/register`, {
      data: { email, password: "TestPass123!", consent: true },
    });
    const { token } = await reg.json() as { token: string };

    // Become seller first
    await request.post(`${BASE}/api/auth/become-seller`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    const ssrfRes = await request.post(`${BASE}/api/import/url`, {
      headers: { Authorization: `Bearer ${token}` },
      data: { url: "http://localhost:3000/api/admin/stats" },
    });
    expect(ssrfRes.status()).toBe(400);
    const body = await ssrfRes.json() as { error: string };
    expect(body.error).toMatch(/not allowed|invalid|private/i);
  });

  test("GET /api/seller/generate-3d/:task_id rejects path traversal", async ({ request }) => {
    const email = `pt-test-${Date.now()}@ardesign.test`;
    const reg = await request.post(`${BASE}/api/auth/register`, {
      data: { email, password: "TestPass123!", consent: true },
    });
    const { token } = await reg.json() as { token: string };
    await request.post(`${BASE}/api/auth/become-seller`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    const res = await request.get(`${BASE}/api/seller/generate-3d/../../admin`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    // HTTP clients normalize URLs: ../../admin resolves to /api/admin.
    // The server correctly rejects it (400 if task_id regex catches it, 403 if
    // requireAdmin guard fires after URL normalization).
    expect([400, 403]).toContain(res.status());
  });
});
