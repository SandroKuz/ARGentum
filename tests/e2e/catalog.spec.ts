import { test, expect } from "@playwright/test";

test.describe("Catalog — Entrance doors", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/doors/entrance");
  });

  test("renders catalog page with title", async ({ page }) => {
    await expect(page.locator("h1.page-title")).toHaveText("Входные двери");
  });

  test("shows product grid after loading", async ({ page }) => {
    // Wait for skeleton to disappear
    await expect(page.locator(".skeleton-card").first()).not.toBeVisible({ timeout: 10_000 });
    const cards = page.locator(".product-card-v2:not(.skeleton-card)");
    await expect(cards.first()).toBeVisible();
  });

  test("search filters products", async ({ page }) => {
    await expect(page.locator(".skeleton-card").first()).not.toBeVisible({ timeout: 10_000 });

    // Type a search that should return fewer results
    const searchInput = page.locator(".catalog-search-input");
    await searchInput.fill("__nonexistent_query__");

    await expect(page.locator(".empty-state")).toBeVisible();

    // Clear search restores results
    await page.click(".catalog-search-clear");
    await expect(page.locator(".empty-state")).not.toBeVisible();
  });

  test("manufacturer filter persists in URL", async ({ page }) => {
    const select = page.locator(".mfr-select");
    const options = await select.locator("option").all();

    if (options.length > 1) {
      // Select second option (first real manufacturer)
      const mfrValue = await options[1].getAttribute("value");
      await select.selectOption(mfrValue!);
      await expect(page.url()).toContain(`mfr=${mfrValue}`);
    }
  });

  test("AR pill links to model page with ?ar=1", async ({ page }) => {
    await expect(page.locator(".skeleton-card").first()).not.toBeVisible({ timeout: 10_000 });

    const arPill = page.locator(".product-ar-pill").first();
    const href = await arPill.getAttribute("href");
    expect(href).toMatch(/\/model\/\d+\?ar=1/);
  });

  test("wishlist button is present on each card", async ({ page }) => {
    await expect(page.locator(".skeleton-card").first()).not.toBeVisible({ timeout: 10_000 });
    await expect(page.locator(".product-wishlist-btn").first()).toBeVisible();
  });
});

test.describe("Catalog — Compare feature", () => {
  test("compare bar appears when one product selected", async ({ page }) => {
    await page.goto("/doors/entrance");
    await expect(page.locator(".skeleton-card").first()).not.toBeVisible({ timeout: 10_000 });

    await page.locator(".product-compare-btn").first().click();
    await expect(page.locator(".compare-bar")).toBeVisible();
    await expect(page.locator(".compare-bar-btn")).toContainText("Выберите ещё");
  });

  test("compare button activates after selecting 2 products", async ({ page }) => {
    await page.goto("/doors/entrance");
    await expect(page.locator(".skeleton-card").first()).not.toBeVisible({ timeout: 10_000 });

    const btns = page.locator(".product-compare-btn");
    const count = await btns.count();
    if (count < 2) {
      test.skip();
      return;
    }

    await btns.nth(0).click();
    await btns.nth(1).click();

    const compareBtn = page.locator(".compare-bar-btn");
    await expect(compareBtn).toBeEnabled();
    await expect(compareBtn).toHaveText("Сравнить");
  });

  test("compare overlay opens and shows attribute rows", async ({ page }) => {
    await page.goto("/doors/entrance");
    await expect(page.locator(".skeleton-card").first()).not.toBeVisible({ timeout: 10_000 });

    const btns = page.locator(".product-compare-btn");
    const count = await btns.count();
    if (count < 2) {
      test.skip();
      return;
    }

    await btns.nth(0).click();
    await btns.nth(1).click();
    await page.click(".compare-bar-btn");

    await expect(page.locator(".compare-overlay")).toBeVisible();
    await expect(page.locator(".compare-row")).toHaveCount(4); // 4 attribute rows
  });

  test("compare overlay can be closed", async ({ page }) => {
    await page.goto("/doors/entrance");
    await expect(page.locator(".skeleton-card").first()).not.toBeVisible({ timeout: 10_000 });

    const btns = page.locator(".product-compare-btn");
    if (await btns.count() < 2) { test.skip(); return; }

    await btns.nth(0).click();
    await btns.nth(1).click();
    await page.click(".compare-bar-btn");
    await expect(page.locator(".compare-overlay")).toBeVisible();

    await page.click(".compare-close");
    await expect(page.locator(".compare-overlay")).not.toBeVisible();
  });
});

test.describe("Catalog — Interior doors", () => {
  test("renders interior catalog with correct title", async ({ page }) => {
    await page.goto("/doors/interior");
    await expect(page.locator("h1.page-title")).toHaveText("Межкомнатные двери");
  });

  test("redirects invalid category to home", async ({ page }) => {
    await page.goto("/doors/bathroom");
    await expect(page).toHaveURL("/");
  });
});
