import { Router } from "express";
import { createHash } from "crypto";
import { rateLimit } from "express-rate-limit";
import type { RouteDeps, AuthRequest, ProductRow, ManufacturerRow, ReferralRow } from "./_types.js";
import { catalogCache } from "../lib/cache.js";
import { VALID_CATEGORIES as VALID_CATS } from "../src/lib/categories.js";

const searchLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  message: { error: "Too many search requests" },
  standardHeaders: true, legacyHeaders: false,
});

export function catalogRouter({ db, stmts, optionalAuth, parseId }: RouteDeps) {
  const router = Router();

  // ── Cache helpers ─────────────────────────────────────────────────────────
  const cacheGet = <T>(key: string) => catalogCache.get(key) as T | undefined;
  const cacheSet = (key: string, value: unknown) => catalogCache.set(key, value);
  const invalidate = (scope?: string) =>
    catalogCache.delPrefix(scope ? `cat:${scope}` : "cat:");
  // Builds "prefix:cat:extra" | "prefix:cat" | "prefix:all"
  const cacheKey = (prefix: string, cat?: string | null, extra?: string | null) =>
    cat && extra ? `${prefix}:${cat}:${extra}` : cat ? `${prefix}:${cat}` : `${prefix}:all`;

  // ── ETag + cached response ────────────────────────────────────────────────
  const etag = (data: unknown) =>
    `"${createHash("sha1").update(JSON.stringify(data)).digest("hex").slice(0, 16)}"`;
  function sendCached(res: import("express").Response, data: unknown, ttl = 60): void {
    res.setHeader("ETag", etag(data));
    res.setHeader("Cache-Control", `public, max-age=${ttl}, stale-while-revalidate=30`);
    res.json(data);
  }

  // GET /api/manufacturers?category=
  router.get("/manufacturers", (req, res) => {
    const { category } = req.query;
    const cat = typeof category === "string" && VALID_CATS.has(category) ? category : null;
    const key = cacheKey("cat:mfr", cat);

    const cached = cacheGet(key);
    if (cached) return res.json(cached);

    const rows = cat
      ? stmts.getManufacturersByCategory.all(cat)
      : stmts.getManufacturers.all();
    cacheSet(key, rows);
    sendCached(res, rows);
  });

  // GET /api/products?category=&manufacturer=&seller=&sort=&limit=&offset=
  router.get("/products", (req, res) => {
    const { category, manufacturer, seller } = req.query;
    const cat = typeof category === "string" && VALID_CATS.has(category) ? category : null;

    // Seller-specific lists are not cached (personalised).
    // Только строка разумной длины (defense-in-depth: дубли параметров уже
    // схлопывает hpp() в server.ts, но не полагаемся на один слой).
    if (seller !== undefined) {
      if (typeof seller !== "string" || seller.length > 120) return res.status(400).json({ error: "Invalid seller" });
      return res.json(stmts.getProductsBySellerSlug.all(seller));
    }

    const mfrSlug = typeof manufacturer === "string" && manufacturer.length <= 80 ? manufacturer : null;

    const VALID_SORTS: Record<string, string> = {
      price_asc:  "p.price ASC",
      price_desc: "p.price DESC",
      name_asc:   "p.name ASC",
      newest:     "p.id DESC",
    };
    const rawSort = typeof req.query.sort === "string" ? req.query.sort : "newest";
    const orderBy = VALID_SORTS[rawSort] ?? "p.id DESC";
    const limit  = Math.min(200, Math.max(1, Number(req.query.limit) || 200));
    const offset = Math.max(0, Number(req.query.offset) || 0);

    // Skip cache when sort/limit/offset are non-default to avoid cache pollution
    const isDefault = !req.query.sort && !req.query.limit && !req.query.offset;
    const key = isDefault ? cacheKey("cat:products", cat, mfrSlug) : null;
    if (key) {
      const cached = cacheGet(key);
      if (cached) return res.json(cached);
    }

    let whereClause = "WHERE p.is_active = 1";
    const params: (string | number)[] = [];
    if (cat) { whereClause += " AND p.category = ?"; params.push(cat); }
    if (mfrSlug) {
      const mfr = stmts.getManufacturerBySlug.get(mfrSlug) as ManufacturerRow | undefined;
      if (!mfr) return res.json([]);
      whereClause += " AND p.manufacturer_id = ?"; params.push(mfr.id);
    }
    params.push(limit, offset);

    const rows = db.prepare(`
      SELECT p.*, m.name as manufacturer_name
      FROM products p
      LEFT JOIN manufacturers m ON m.id = p.manufacturer_id
      ${whereClause}
      ORDER BY ${orderBy}
      LIMIT ? OFFSET ?
    `).all(...params) as ProductRow[];

    if (key) cacheSet(key, rows);
    sendCached(res, rows);
  });

  // GET /api/products/trending?limit=8
  // Top products by AR views in last 7 days — "what's hot this week"
  router.get("/products/trending", (req, res) => {
    const limit = Math.min(20, Math.max(1, Math.trunc(Number(req.query.limit)) || 8)); // LIMIT -1 в SQLite = без лимита
    const key = `cat:trending:${limit}`;
    const cached = cacheGet(key);
    if (cached) return sendCached(res, cached, 300);

    const rows = db.prepare(`
      SELECT p.*, m.name as manufacturer_name, COUNT(av.id) as ar_views_7d
      FROM products p
      LEFT JOIN manufacturers m ON m.id = p.manufacturer_id
      LEFT JOIN ar_views av ON av.model_id = p.id
        AND av.created_at >= datetime('now', '-7 days')
      WHERE p.is_active = 1
      GROUP BY p.id
      ORDER BY ar_views_7d DESC, p.id DESC
      LIMIT ?
    `).all(limit);

    cacheSet(key, rows);
    sendCached(res, rows, 300); // 5-min cache
  });

  // GET /api/products/search?q=&limit=
  router.get("/products/search", searchLimiter, (req, res) => {
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    if (!q || q.length < 2) return res.json([]);
    const limit = Math.min(50, Math.max(1, Math.trunc(Number(req.query.limit)) || 20)); // LIMIT -1 в SQLite = без лимита
    const pattern = `%${q.replace(/[%_]/g, "\\$&")}%`;
    const rows = db.prepare(`
      SELECT p.id, p.name, p.price, p.category, p.thumbnail_url, p.model_url, p.is_active,
             m.name as manufacturer_name
      FROM products p LEFT JOIN manufacturers m ON m.id = p.manufacturer_id
      WHERE p.is_active = 1
        AND (p.name LIKE ? ESCAPE '\\' OR m.name LIKE ? ESCAPE '\\')
      ORDER BY
        CASE WHEN LOWER(p.name) LIKE LOWER(?) THEN 0 ELSE 1 END,
        p.name ASC
      LIMIT ?
    `).all(pattern, pattern, `${q}%`, limit);
    res.json(rows);
  });

  // GET /api/products/:id?ref=
  router.get("/products/:id", optionalAuth, (req: AuthRequest, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid product id" });

    // Individual product cached 30s (price/name changes need fast propagation)
    const key = `cat:product:${id}`;
    let product = cacheGet<ProductRow>(key);
    if (!product) {
      product = stmts.getProductById.get(id) as ProductRow | undefined;
      if (!product) return res.status(404).json({ error: "Product not found" });
      cacheSet(key, product);
    }

    const { ref } = req.query;
    let discount = null;
    if (ref && typeof ref === "string" && /^[a-z0-9]{6,32}$/i.test(ref)) {
      const refLink = stmts.getReferralBySlug.get(ref) as ReferralRow | undefined;
      if (refLink && refLink.model_id === product.id) {
        // seller_email НЕ отдаём: это персональные данные продавца (99-З), а
        // клиенту нужен только процент скидки.
        discount = { percent: refLink.discount_percent };
        db.prepare("UPDATE sessions SET ref_seller_id = ? WHERE id = ?")
          .run(refLink.seller_id, req.sessionId);
      }
    }

    sendCached(res, { product, discount }, 30);
  });

  // GET /api/products/:id/colors — RAL + seller-custom palette
  // Public; returns [] for products without any custom colours (UI then falls
  // back to a baseline RAL palette client-side).
  router.get("/products/:id/colors", (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid product id" });
    const rows = db.prepare(`
      SELECT id, hex, name, ral_code, sort_order
      FROM product_colors
      WHERE product_id = ?
      ORDER BY sort_order ASC, id ASC
    `).all(id);
    res.json(rows);
  });

  // GET /api/products/:id/similar — collaborative filtering recommendations
  // "Users who viewed this also viewed..." + same-category fallback
  router.get("/products/:id/similar", (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid product id" });

    const key = `cat:similar:${id}`;
    const cached = cacheGet(key);
    if (cached) return sendCached(res, cached, 120);

    const product = stmts.getProductById.get(id) as ProductRow | undefined;
    if (!product) return res.status(404).json({ error: "Not found" });

    // Collaborative filtering: users who viewed this also viewed...
    const collaborative = db.prepare(`
      SELECT p.*, m.name as manufacturer_name, COUNT(*) as score
      FROM ar_views av1
      JOIN ar_views av2 ON av1.user_id = av2.user_id
        AND av2.model_id != av1.model_id
      JOIN products p ON p.id = av2.model_id
      LEFT JOIN manufacturers m ON m.id = p.manufacturer_id
      WHERE av1.model_id = ? AND p.is_active = 1
        AND av1.user_id IS NOT NULL
      GROUP BY p.id
      ORDER BY score DESC
      LIMIT 6
    `).all(id) as (ProductRow & { score: number })[];

    // Fallback to same-category if not enough collaborative data
    let results = collaborative;
    if (results.length < 4) {
      const needed = 6 - results.length;
      const existingIds = [id, ...results.map(r => r.id)];
      const placeholders = existingIds.map(() => "?").join(",");
      const fallback = db.prepare(`
        SELECT p.*, m.name as manufacturer_name, 0 as score
        FROM products p
        LEFT JOIN manufacturers m ON m.id = p.manufacturer_id
        WHERE p.category = ? AND p.is_active = 1
          AND p.id NOT IN (${placeholders})
        ORDER BY p.id DESC
        LIMIT ?
      `).all(product.category, ...existingIds, needed) as (ProductRow & { score: number })[];
      results = [...results, ...fallback];
    }

    cacheSet(key, results);
    sendCached(res, results, 120);
  });

  // Expose invalidation so seller mutations can clear stale cache
  (router as typeof router & { invalidateCache: (scope?: string) => void }).invalidateCache = invalidate;

  return router;
}
