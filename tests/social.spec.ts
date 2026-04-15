import { test, expect } from "@playwright/test";

/**
 * Social features: reviews, wishlist, votes
 */

const BASE = process.env.BASE_URL ?? "http://localhost:3000";

async function registerUser(request: import("@playwright/test").APIRequestContext) {
  const email = `social-${Date.now()}-${Math.random().toString(36).slice(2)}@ardesign.test`;
  const reg = await request.post(`${BASE}/api/auth/register`, {
    data: { email, password: "TestPass123!", consent: true },
  });
  const { token } = await reg.json() as { token: string };
  return { token, email };
}

async function getFirstProductId(request: import("@playwright/test").APIRequestContext) {
  const res = await request.get(`${BASE}/api/products`);
  const products = await res.json() as Array<{ id: number }>;
  if (!products.length) return null;
  return products[0].id;
}

test.describe("Reviews API", () => {
  test("GET /api/products/:id/reviews returns reviews array", async ({ request }) => {
    const productId = await getFirstProductId(request);
    if (!productId) { test.skip(true, "No products"); return; }
    const res = await request.get(`${BASE}/api/products/${productId}/reviews`);
    expect(res.status()).toBe(200);
    const body = await res.json() as { reviews: unknown[]; stats: unknown };
    expect(Array.isArray(body.reviews)).toBe(true);
    expect(typeof body.stats).toBe("object");
  });

  test("POST review requires auth or session", async ({ request }) => {
    const productId = await getFirstProductId(request);
    if (!productId) { test.skip(true, "No products"); return; }

    // Unauthenticated review — should be allowed (session-based) or 401
    const res = await request.post(`${BASE}/api/products/${productId}/reviews`, {
      data: { rating: 5, text: "Отличная дверь!" },
    });
    // Either 200 (anonymous reviews allowed) or 401 (auth required)
    expect([200, 401]).toContain(res.status());
  });

  test("POST review with invalid rating is rejected", async ({ request }) => {
    const productId = await getFirstProductId(request);
    if (!productId) { test.skip(true, "No products"); return; }
    const { token } = await registerUser(request);

    const res = await request.post(`${BASE}/api/products/${productId}/reviews`, {
      headers: { Authorization: `Bearer ${token}` },
      data: { rating: 10, text: "Too high" }, // rating must be 1-5
    });
    expect([400, 422]).toContain(res.status());
  });

  test("POST review with invalid product id returns 404", async ({ request }) => {
    const { token } = await registerUser(request);
    const res = await request.post(`${BASE}/api/products/9999999/reviews`, {
      headers: { Authorization: `Bearer ${token}` },
      data: { rating: 5, text: "Test" },
    });
    expect(res.status()).toBe(404);
  });
});

test.describe("Wishlist API", () => {
  test("GET /api/wishlist requires auth", async ({ request }) => {
    const res = await request.get(`${BASE}/api/wishlist`);
    expect(res.status()).toBe(401);
  });

  test("GET /api/wishlist returns items array for authenticated user", async ({ request }) => {
    const { token } = await registerUser(request);
    const res = await request.get(`${BASE}/api/wishlist`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.status()).toBe(200);
    const body = await res.json() as { items: unknown[] };
    expect(Array.isArray(body.items)).toBe(true);
  });

  test("POST/DELETE /api/wishlist toggle works", async ({ request }) => {
    const productId = await getFirstProductId(request);
    if (!productId) { test.skip(true, "No products"); return; }
    const { token } = await registerUser(request);
    if (!token) { test.skip(true, "Registration rate-limited"); return; }

    // Add to wishlist
    const add = await request.post(`${BASE}/api/wishlist`, {
      headers: { Authorization: `Bearer ${token}` },
      data: { product_id: productId },
    });
    expect([200, 201]).toContain(add.status());

    // Remove from wishlist
    const del = await request.delete(`${BASE}/api/wishlist/${productId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect([200, 204]).toContain(del.status());
  });
});

test.describe("Catalog API (additional)", () => {
  test("GET /api/products/:id returns product details", async ({ request }) => {
    const productId = await getFirstProductId(request);
    if (!productId) { test.skip(true, "No products"); return; }

    const res = await request.get(`${BASE}/api/products/${productId}`);
    expect(res.status()).toBe(200);
    const body = await res.json() as { product: Record<string, unknown> };
    expect(body.product.id).toBe(productId);
    expect(typeof body.product.name).toBe("string");
    expect(typeof body.product.price).toBe("number");
    expect(typeof body.product.model_url).toBe("string");
  });

  test("GET /api/products?category=entrance filters by category", async ({ request }) => {
    const res = await request.get(`${BASE}/api/products?category=entrance`);
    expect(res.status()).toBe(200);
    const products = await res.json() as Array<{ category: string }>;
    expect(Array.isArray(products)).toBe(true);
    // All returned products should be entrance category
    if (products.length > 0) {
      expect(products.every(p => p.category === "entrance")).toBe(true);
    }
  });

  test("GET /api/quota returns quota info", async ({ request }) => {
    const res = await request.get(`${BASE}/api/quota`);
    expect(res.status()).toBe(200);
    const body = await res.json() as Record<string, unknown>;
    expect(typeof body.used).toBe("number");
    expect(typeof body.limit).toBe("number");
  });

  test("GET /api/ar/recent returns activity feed", async ({ request }) => {
    const res = await request.get(`${BASE}/api/ar/recent`);
    expect(res.status()).toBe(200);
    expect(Array.isArray(await res.json())).toBe(true);
  });
});

test.describe("Admin API", () => {
  test("GET /api/admin/stats requires admin role", async ({ request }) => {
    const res = await request.get(`${BASE}/api/admin/stats`);
    expect(res.status()).toBe(401);
  });

  test("GET /api/admin/stats returns 403 for regular user", async ({ request }) => {
    const { token } = await registerUser(request);
    if (!token) { test.skip(true, "Registration rate-limited"); return; }
    const res = await request.get(`${BASE}/api/admin/stats`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    // 403 for authenticated non-admin users (401 if rate-limited and token is empty)
    expect([401, 403]).toContain(res.status());
  });
});
