/**
 * Retail QR-codes generator — for in-store / partner-shop placement.
 *
 * Usage: npm run qr:generate
 *   or:  APP_URL=https://ardesign.by npx tsx scripts/generate-qr.ts
 *
 * Output: dist/qr-retail.html — printable A4-friendly grid of QR cards,
 * one per active product. Each card has the QR + product name + price +
 * dimensions + the slug "ardesign.by/m/<id>".
 *
 * Operator workflow:
 *   1. npm run qr:generate
 *   2. open dist/qr-retail.html in any browser
 *   3. Cmd/Ctrl + P → "Save as PDF" → 200% scale on photo-paper
 *   4. cut along the grid → leave 1 stack at each partner shop
 *
 * Why no npm dep:
 *   We render QRs by linking to api.qrserver.com (free public service,
 *   no API key, MIT-style usage). Adding a 200KB qrcode npm dep just
 *   for an offline-print tool is over-engineering. The URLs that get
 *   sent are public product pages — no privacy leakage.
 *
 * If qrserver.com goes down, the script still produces a valid HTML
 * with broken <img> tags — operator can paste URLs into any other QR
 * generator (qr-code-monkey, the-qrcode-generator, etc.) without
 * re-running the script.
 */
import Database from "better-sqlite3";
import { writeFileSync, mkdirSync } from "fs";
import { fileURLToPath } from "url";
import path from "path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const dbPath  = process.env.DATABASE_URL || path.join(ROOT, "database.db");
const APP_URL = process.env.APP_URL      || "https://ardesign.by";
const OUT_DIR = path.join(ROOT, "dist");
const OUT     = path.join(OUT_DIR, "qr-retail.html");

const db = new Database(dbPath, { readonly: true });

interface Row {
  id: number; name: string; price: number;
  width_mm: number; height_mm: number;
  manufacturer_name: string | null;
}

const rows = db.prepare(`
  SELECT p.id, p.name, p.price, p.width_mm, p.height_mm, m.name AS manufacturer_name
  FROM products p
  LEFT JOIN manufacturers m ON m.id = p.manufacturer_id
  WHERE p.is_active = 1
  ORDER BY p.created_at DESC
  LIMIT 100
`).all() as Row[];

db.close();

if (rows.length === 0) {
  console.error("[qr:generate] No active products in DB. Add some first.");
  process.exit(1);
}

const esc = (s: string) => s
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;");

const card = (r: Row) => {
  const url   = `${APP_URL}/m/${r.id}`;
  const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(url)}`;
  return `
    <article class="card">
      <img class="qr" src="${qrSrc}" alt="QR ${esc(r.name)}" loading="lazy"/>
      <div class="meta">
        <p class="name">${esc(r.name)}</p>
        <p class="sub">${esc(r.manufacturer_name ?? "")} · ${r.width_mm}×${r.height_mm} мм</p>
        <p class="price">${r.price.toLocaleString("ru-BY")} BYN</p>
        <p class="cta">Сначала примерь. Потом купи.</p>
        <p class="url">${url.replace(/^https?:\/\//, "")}</p>
      </div>
    </article>`;
};

const html = `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8"/>
<title>ARdesign — retail QR (${rows.length} products)</title>
<style>
  @page { size: A4; margin: 12mm; }
  body { font-family: -apple-system, "SF Pro Display", "Helvetica Neue", Arial, sans-serif;
         color: #1d1d1f; margin: 0; padding: 16px; background: #f5f5f7; }
  h1   { font-size: 14px; font-weight: 500; color: #6e6e73; margin: 0 0 12px; }
  .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12mm; }
  @media print { .grid { gap: 8mm; } body { background: #fff; } h1 { display: none; } }
  .card {
    background: #fff; border: 1px solid #e0e0e3; border-radius: 8px;
    padding: 14px; display: grid; grid-template-columns: 100px 1fr; gap: 14px;
    page-break-inside: avoid; align-items: center;
  }
  .qr   { width: 100px; height: 100px; border: 1px solid #f0f0f3; border-radius: 4px; }
  .meta { line-height: 1.35; }
  .name  { font-size: 14px; font-weight: 600; margin: 0 0 2px; color: #1d1d1f; }
  .sub   { font-size: 11px; color: #6e6e73; margin: 0 0 6px; }
  .price { font-size: 16px; font-weight: 700; color: #ff6b5b; margin: 0 0 8px; letter-spacing: -.01em; }
  .cta   { font-size: 11px; font-weight: 500; color: #3a3a3a; margin: 0 0 4px; }
  .url   { font-size: 10px; color: #8e8e93; margin: 0; font-variant-numeric: tabular-nums; }
</style>
</head>
<body>
  <h1>ARdesign retail QR · ${rows.length} карточек · printable A4 · ${new Date().toISOString().split("T")[0]}</h1>
  <div class="grid">
    ${rows.map(card).join("\n")}
  </div>
</body>
</html>
`;

mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(OUT, html, "utf-8");

console.log(`[qr:generate] Wrote ${rows.length} QR cards → ${OUT}`);
console.log(`[qr:generate] Open in browser, Cmd+P → "Save as PDF" for printable version.`);
