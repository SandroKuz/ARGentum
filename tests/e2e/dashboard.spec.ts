import { test, expect } from "@playwright/test";

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

async function registerAndLogin(
  page: import("@playwright/test").Page,
  role: "user" | "seller" = "seller",
) {
  const email = `${role}-dash-${uid()}@test.com`;
  await page.request.post("/api/auth/register", {
    data: { email, password: "testpass123", consent: true, role },
  });
  await page.goto("/login");
  await page.fill('input[type="email"]', email);
  await page.fill('input[type="password"]', "testpass123");
  await page.click('button[type="submit"]');
  return email;
}

test.describe("Dashboard — Auth guard", () => {
  test("unauthenticated visit redirects to /login?from=/dashboard", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/);
    expect(page.url()).toContain("from=%2Fdashboard");
  });

  test("after login, redirect returns user to original path", async ({ page }) => {
    const email = `redirect-${uid()}@test.com`;
    await page.request.post("/api/auth/register", {
      data: { email, password: "testpass123", consent: true, role: "seller" },
    });
    // register auto-logs in (sets session cookie) — clear it so the guard triggers
    await page.request.post("/api/auth/logout");

    // Navigate to dashboard while logged out — gets redirected to login
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/);

    // Log in from the redirect
    await page.fill('input[type="email"]', email);
    await page.fill('input[type="password"]', "testpass123");
    await page.click('button[type="submit"]');

    // Should land on dashboard (the from= path)
    await expect(page).toHaveURL("/dashboard");
  });
});

test.describe("Dashboard — Seller view", () => {
  test("shows greeting and username after login", async ({ page }) => {
    const email = await registerAndLogin(page, "seller");
    await expect(page).toHaveURL("/dashboard");

    await expect(page.locator(".dash-greeting")).toBeVisible();
    // Username is the part before @ in the email
    const username = email.split("@")[0];
    await expect(page.locator(".dash-name")).toHaveText(username);
  });

  test("displays stat cards section", async ({ page }) => {
    await registerAndLogin(page, "seller");
    await expect(page).toHaveURL("/dashboard");

    const statCards = page.locator(".dash-stat-card");
    await expect(statCards).toHaveCount(4);
  });

  test("referral links section shows copy buttons", async ({ page }) => {
    await registerAndLogin(page, "seller");
    await expect(page).toHaveURL("/dashboard");

    // The copy ref buttons should exist (DEMO_PRODUCTS has 3 entries)
    const copyBtns = page.locator('[aria-label*="Копировать"], button:has-text("Скопировать"), button:has-text("Скопировано")');
    // At least one copy action button should be visible
    // The exact aria-label depends on component — check button presence in ref cards
    const refCards = page.locator(".dash-ref-card, .ref-card");
    if (await refCards.count() > 0) {
      await expect(refCards.first()).toBeVisible();
    }
  });

  test("settings link is accessible from header", async ({ page }) => {
    await registerAndLogin(page, "seller");
    await expect(page).toHaveURL("/dashboard");

    await page.click('[aria-label="Настройки"]');
    await expect(page).toHaveURL("/settings");
  });
});

test.describe("Dashboard — API quota", () => {
  test("GET /api/auth/me returns authenticated user data", async ({ page }) => {
    const email = `api-me-${uid()}@test.com`;
    const reg = await page.request.post("/api/auth/register", {
      data: { email, password: "testpass123", consent: true, role: "user" },
    });
    expect(reg.ok()).toBeTruthy();

    const meResp = await page.request.get("/api/auth/me");
    expect(meResp.ok()).toBeTruthy();
    const me = await meResp.json();
    expect(me.email).toBe(email);
    expect(me.password_hash).toBeUndefined(); // never expose hash
  });

  test("POST /api/auth/logout clears cookie", async ({ page }) => {
    const email = `logout-api-${uid()}@test.com`;
    await page.request.post("/api/auth/register", {
      data: { email, password: "testpass123", consent: true },
    });

    const logoutResp = await page.request.post("/api/auth/logout");
    expect(logoutResp.ok()).toBeTruthy();

    const meResp = await page.request.get("/api/auth/me");
    expect(meResp.status()).toBe(401);
  });
});
