import { test, expect } from "@playwright/test";
import crypto from "crypto";

/**
 * Payment & webhook tests.
 * POST /api/payments/create — requires auth
 * POST /api/payments/webhook — HMAC verification
 */

const BASE      = process.env.BASE_URL   ?? "http://localhost:3000";
const SHOP_KEY  = process.env.BEPAID_SHOP_KEY ?? "test-key";

async function registerAndLogin(request: Parameters<typeof test>[1] extends (...a: infer A) => unknown ? never : never, r: import("@playwright/test").APIRequestContext) {
  const email = `pay-test-${Date.now()}@ardesign.test`;
  const reg = await r.post(`${BASE}/api/auth/register`, {
    data: { email, password: "TestPass123!", consent: true },
  });
  const body = await reg.json() as { token: string; user: { id: number } };
  return { token: body.token, userId: body.user.id, email };
}

test.describe("Payments API", () => {
  test("POST /api/payments/create requires auth", async ({ request }) => {
    const res = await request.post(`${BASE}/api/payments/create`, {
      data: { email: "test@test.com" },
    });
    expect(res.status()).toBe(401);
  });

  test("POST /api/payments/create returns checkout_url or demo for authenticated user", async ({ request }) => {
    const { token } = await registerAndLogin(null as never, request);
    const res = await request.post(`${BASE}/api/payments/create`, {
      headers: { Authorization: `Bearer ${token}` },
      data: {},
    });
    expect(res.status()).toBe(200);
    const body = await res.json() as { checkout_url?: string; demo?: boolean };
    // Either real checkout or demo mode — both valid
    expect(body.checkout_url || body.demo).toBeTruthy();
  });
});

test.describe("Webhook security", () => {
  test("webhook rejects missing signature", async ({ request }) => {
    const res = await request.post(`${BASE}/api/payments/webhook`, {
      headers: { "Content-Type": "application/json" },
      data: { transaction: { status: "successful" } },
    });
    expect([400, 401, 403]).toContain(res.status());
  });

  test("webhook rejects wrong HMAC signature", async ({ request }) => {
    const body = JSON.stringify({
      transaction: {
        uid: `test-${Date.now()}`,
        status: "successful",
        amount: 2000,
        currency: "BYN",
        tracking_id: "1",
      },
    });

    const wrongSig = crypto
      .createHmac("sha256", "wrong-key-totally-fake")
      .update(Buffer.from(body))
      .digest("hex");

    const res = await request.post(`${BASE}/api/payments/webhook`, {
      headers: {
        "Content-Type": "application/json",
        "X-Webhook-Signature": wrongSig,
      },
      data: body,
    });
    expect([400, 401, 403]).toContain(res.status());
  });

  test("webhook accepts correct HMAC (demo key)", async ({ request }) => {
    // Only meaningful when BEPAID_SHOP_KEY is set to test-key in test env
    if (SHOP_KEY === "test-key") {
      test.skip(true, "BEPAID_SHOP_KEY not configured for test — skipping HMAC acceptance test");
      return;
    }

    const uid = `test-uid-${Date.now()}`;
    const body = JSON.stringify({
      transaction: {
        uid,
        status: "successful",
        amount: 2000,
        currency: "BYN",
        tracking_id: "1",
        customer: { email: "test@ardesign.test" },
      },
    });

    const sig = crypto
      .createHmac("sha256", SHOP_KEY)
      .update(Buffer.from(body))
      .digest("hex");

    const res = await request.post(`${BASE}/api/payments/webhook`, {
      headers: {
        "Content-Type": "application/json",
        "X-Webhook-Signature": sig,
      },
      data: body,
    });
    // 200 = processed, 404 = user not found — both acceptable in test
    expect([200, 404]).toContain(res.status());
  });
});
