import { test, expect } from "@playwright/test";

// Unique email per test run to avoid DB conflicts across retries
function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

test.describe("Auth — Registration", () => {
  test("user can register a new account and lands on onboarding", async ({ page }) => {
    const email = `user-${uid()}@test.com`;
    await page.goto("/register");

    await page.fill('input[type="email"]', email);
    await page.fill('input[type="password"]', "testpass123");
    // consent checkbox
    await page.check('label.auth-v2-consent input[type="checkbox"]');

    await page.click('button[type="submit"]');

    await expect(page).toHaveURL("/onboarding");
  });

  test("seller can register and lands on onboarding", async ({ page }) => {
    const email = `seller-${uid()}@test.com`;
    await page.goto("/register");

    await page.fill('input[type="email"]', email);
    await page.fill('input[type="password"]', "testpass123");
    // Switch to seller role
    await page.click('button:has-text("Продавец")');
    await page.check('label.auth-v2-consent input[type="checkbox"]');
    await page.click('button[type="submit"]');

    await expect(page).toHaveURL("/onboarding");
  });

  test("submit is disabled without consent", async ({ page }) => {
    await page.goto("/register");
    await page.fill('input[type="email"]', `x-${uid()}@test.com`);
    await page.fill('input[type="password"]', "testpass123");
    // Do NOT check consent

    const submitBtn = page.locator('button[type="submit"]');
    await expect(submitBtn).toBeDisabled();
  });

  test("shows error on duplicate email", async ({ page }) => {
    const email = `dup-${uid()}@test.com`;

    // First registration
    await page.goto("/register");
    await page.fill('input[type="email"]', email);
    await page.fill('input[type="password"]', "testpass123");
    await page.check('label.auth-v2-consent input[type="checkbox"]');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL("/onboarding");

    // Log out via API then attempt to register same email
    await page.request.post("/api/auth/logout");
    await page.goto("/register");
    await page.fill('input[type="email"]', email);
    await page.fill('input[type="password"]', "testpass123");
    await page.check('label.auth-v2-consent input[type="checkbox"]');
    await page.click('button[type="submit"]');

    await expect(page.locator(".auth-v2-error")).toBeVisible();
  });
});

test.describe("Auth — Login", () => {
  test("login with correct credentials redirects user to catalog", async ({ page }) => {
    const email = `login-user-${uid()}@test.com`;

    // Register first via API (faster than UI)
    await page.request.post("/api/auth/register", {
      data: { email, password: "testpass123", consent: true, role: "user" },
    });
    await page.request.post("/api/auth/logout");

    await page.goto("/login");
    await page.fill('input[type="email"]', email);
    await page.fill('input[type="password"]', "testpass123");
    await page.click('button[type="submit"]');

    // User → catalog (entrance or interior)
    await expect(page).toHaveURL(/\/doors\//);
  });

  test("login with correct credentials redirects seller to dashboard", async ({ page }) => {
    const email = `login-seller-${uid()}@test.com`;

    await page.request.post("/api/auth/register", {
      data: { email, password: "testpass123", consent: true, role: "seller" },
    });
    await page.request.post("/api/auth/logout");

    await page.goto("/login");
    await page.fill('input[type="email"]', email);
    await page.fill('input[type="password"]', "testpass123");
    await page.click('button[type="submit"]');

    await expect(page).toHaveURL("/dashboard");
  });

  test("shows error on wrong password", async ({ page }) => {
    const email = `wrong-pw-${uid()}@test.com`;

    await page.request.post("/api/auth/register", {
      data: { email, password: "correctpass123", consent: true },
    });

    await page.goto("/login");
    await page.fill('input[type="email"]', email);
    await page.fill('input[type="password"]', "wrongpassword");
    await page.click('button[type="submit"]');

    await expect(page.locator(".auth-v2-error")).toBeVisible();
    await expect(page).toHaveURL("/login");
  });

  test("shows error on non-existent email", async ({ page }) => {
    await page.goto("/login");
    await page.fill('input[type="email"]', `ghost-${uid()}@test.com`);
    await page.fill('input[type="password"]', "somepassword1");
    await page.click('button[type="submit"]');

    await expect(page.locator(".auth-v2-error")).toBeVisible();
  });
});

test.describe("Auth — Session & Logout", () => {
  test("logout clears session and redirects to home or login", async ({ page }) => {
    const email = `logout-${uid()}@test.com`;

    await page.request.post("/api/auth/register", {
      data: { email, password: "testpass123", consent: true, role: "seller" },
    });

    await page.goto("/login");
    await page.fill('input[type="email"]', email);
    await page.fill('input[type="password"]', "testpass123");
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL("/dashboard");

    // Click logout button in dashboard header
    await page.click('[aria-label="Выйти"]');

    // After logout, dashboard should not be accessible
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/);
  });

  test("auth guard redirects /dashboard to /login?from=/dashboard", async ({ page }) => {
    await page.goto("/dashboard");

    await expect(page).toHaveURL(/\/login/);
    await expect(page.url()).toContain("from=%2Fdashboard");
  });

  test("/me endpoint returns 401 when not authenticated", async ({ request }) => {
    const resp = await request.get("/api/auth/me");
    expect(resp.status()).toBe(401);
  });
});
