/**
 * Generate WebP thumbnail screenshots by visiting live model pages.
 * Requires Vite dev server on :5173 and Express API on :3000.
 *
 * Usage: npx tsx scripts/gen-thumbnails.ts
 */

import { chromium } from "playwright";
import Database from "better-sqlite3";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "public/thumbnails");
const BASE = process.env.APP_URL || "http://127.0.0.1:3000";

fs.mkdirSync(OUT, { recursive: true });

const db = new Database(path.join(ROOT, "database.db"));

// Get one product ID per unique model file
const skipDone = process.argv.includes("--skip-done");
const models = db.prepare(`
  SELECT model_url, MIN(id) as id
  FROM products WHERE is_active = 1
  ${skipDone ? "AND thumbnail_url IS NULL" : ""}
  GROUP BY model_url
`).all() as { model_url: string; id: number }[];

console.log(`Generating thumbnails for ${models.length} unique models via ${BASE}...`);

const CHROMIUM_PATH = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
  || "/root/.cache/ms-playwright/chromium-1194/chrome-linux/chrome";

const browser = await chromium.launch({
  executablePath: CHROMIUM_PATH,
  args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-gpu"],
  headless: true,
});

const page = await browser.newPage();
await page.setViewportSize({ width: 480, height: 480 });

// Hide everything except the model-viewer fill area
await page.addStyleTag({ content: `
  .model-header, .model-sheet, .ar-placed-bar-wrap,
  .seller-ref-banner, .model-reviews-wrap, .model-ba-wrap,
  .cookie-banner, .bottom-nav, .quota-banner,
  .ar-scan-overlay, .ar-overlay { display: none !important; }
  .model-viewer-fill { position: fixed !important; inset: 0 !important; z-index: 9999 !important; }
  body, html { background: #f7f5f2 !important; overflow: hidden !important; }
` });

let successCount = 0;

for (const { model_url, id } of models) {
  const slug = path.basename(model_url, ".glb");
  const filename = `${slug}.jpg`;
  const outPath = path.join(OUT, filename);

  console.log(`  → /model/${id} (${slug})`);

  try {
    await page.goto(`${BASE}/model/${id}`, { waitUntil: "networkidle", timeout: 20000 });

    // Re-inject style after navigation
    await page.addStyleTag({ content: `
      .model-header, .model-sheet, .ar-placed-bar-wrap,
      .seller-ref-banner, .model-reviews-wrap, .model-ba-wrap,
      .cookie-banner, .bottom-nav, .quota-banner { display: none !important; }
      .model-viewer-fill { position: fixed !important; inset: 0 !important; z-index: 9999 !important; }
      body, html { background: #f7f5f2 !important; overflow: hidden !important; }
    ` });

    // Wait for model-viewer to be in DOM (large GLB files need more time)
    await page.waitForSelector("model-viewer", { timeout: 30000 });

    // Wait for it to signal loaded
    await page.waitForFunction(() => {
      const mv = document.querySelector("model-viewer") as any;
      return mv && mv.loaded === true;
    }, { timeout: 20000 }).catch(() => { /* screenshot anyway */ });

    await page.waitForTimeout(1000);

    const mvBox = await page.locator("model-viewer").boundingBox();
    if (mvBox) {
      await page.screenshot({
        path: outPath,
        type: "jpeg",
        quality: 85,
        clip: { x: mvBox.x, y: mvBox.y, width: Math.min(mvBox.width, 480), height: Math.min(mvBox.height, 480) },
      });
    } else {
      await page.screenshot({ path: outPath, type: "jpeg", quality: 85 });
    }

    db.prepare("UPDATE products SET thumbnail_url = ? WHERE model_url = ?")
      .run(`/thumbnails/${filename}`, model_url);

    console.log(`  ✓  ${filename}`);
    successCount++;
  } catch (err: any) {
    console.warn(`  ✗  ${slug}: ${err?.message?.split("\n")[0]}`);
  }
}

await browser.close();
db.close();

console.log(`\nDone: ${successCount}/${models.length} thumbnails generated.`);
if (successCount > 0) {
  console.log(`Files: public/thumbnails/`);
  console.log(`DB:    thumbnail_url updated for all matching products`);
}
