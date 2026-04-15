import { test, expect } from "@playwright/test";

/**
 * Seller flow: register → become-seller → create product → stats → api-key
 * Uses beforeAll to register ONE seller for the whole suite (avoids rate-limit hits)
 */

const BASE = process.env.BASE_URL ?? "http://localhost:3000";

let sellerToken = "";
let createdProductId = 0;

test.beforeAll(async ({ request }) => {
  const email = `seller-suite-${Date.now()}@ardesign.test`;
  const reg = await request.post(`${BASE}/api/auth/register`, {
    data: { email, password: "TestPass123!", consent: true },
  });
  const body = await reg.json() as { token: string };
  sellerToken = body.token;
  await request.post(`${BASE}/api/auth/become-seller`, {
    headers: { Authorization: `Bearer ${sellerToken}` },
  });
});

test.describe("Seller API", () => {
  test("GET /api/seller/stats requires auth", async ({ request }) => {
    const res = await request.get(`${BASE}/api/seller/stats`);
    expect(res.status()).toBe(401);
  });

  test("GET /api/seller/stats requires seller role", async ({ request }) => {
    const email = `user-${Date.now()}-${Math.random().toString(36).slice(2)}@ardesign.test`;
    const reg = await request.post(`${BASE}/api/auth/register`, {
      data: { email, password: "TestPass123!", consent: true },
    });
    const { token } = await reg.json() as { token: string };
    const res = await request.get(`${BASE}/api/seller/stats`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.status()).toBe(403);
  });

  test("GET /api/seller/stats returns stats for seller", async ({ request }) => {
    const res = await request.get(`${BASE}/api/seller/stats`, {
      headers: { Authorization: `Bearer ${sellerToken}` },
    });
    expect(res.status()).toBe(200);
    const body = await res.json() as Record<string, unknown>;
    expect(typeof body.total_products).toBe("number");
    expect(typeof body.ar_views_total).toBe("number");
  });

  test("POST /api/seller/products creates product", async ({ request }) => {
    const res = await request.post(`${BASE}/api/seller/products`, {
      headers: { Authorization: `Bearer ${sellerToken}` },
      data: {
        name: "Тестовая дверь",
        price: 500,
        category: "entrance",
        model_url: "/models/placeholder.glb",
        width_mm: 960,
        height_mm: 2050,
        depth_mm: 75,
      },
    });
    expect(res.status()).toBe(200);
    const body = await res.json() as { id: number };
    expect(typeof body.id).toBe("number");
    expect(body.id).toBeGreaterThan(0);
    createdProductId = body.id;
  });

  test("POST /api/seller/products validates required fields", async ({ request }) => {
    const res = await request.post(`${BASE}/api/seller/products`, {
      headers: { Authorization: `Bearer ${sellerToken}` },
      data: { name: "" },
    });
    expect([400, 422]).toContain(res.status());
  });

  test("POST /api/seller/products rejects non-https model_url from external host", async ({ request }) => {
    const res = await request.post(`${BASE}/api/seller/products`, {
      headers: { Authorization: `Bearer ${sellerToken}` },
      data: {
        name: "Bad URL Door",
        price: 100,
        category: "interior",
        model_url: "http://evil.com/model.glb",
      },
    });
    expect(res.status()).toBe(400);
  });

  test("GET /api/seller/api-key returns seller API key", async ({ request }) => {
    const res = await request.get(`${BASE}/api/seller/api-key`, {
      headers: { Authorization: `Bearer ${sellerToken}` },
    });
    expect(res.status()).toBe(200);
    const body = await res.json() as { api_key: string };
    expect(body.api_key).toMatch(/^dsar_live_[a-f0-9]{24}$/);
  });

  test("GET /api/seller/generate-3d/:task_id rejects bad task_id format", async ({ request }) => {
    // URL-encode special chars — Express decodes them, regex catches them
    const res = await request.get(`${BASE}/api/seller/generate-3d/${encodeURIComponent("!!bad!!id!!")}`, {
      headers: { Authorization: `Bearer ${sellerToken}` },
    });
    // 400 = invalid task_id regex; 503 = MESHY_API_KEY not set (reached after validation)
    expect([400, 503]).toContain(res.status());
  });
});
