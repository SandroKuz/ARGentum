import { Router } from "express";
import { createHash } from "crypto";
import { rateLimit } from "express-rate-limit";
import type { RouteDeps, AuthRequest, ProductRow, ManufacturerRow, ReferralRow } from "./_types.js";
import { catalogCache } from "../lib/cache.js";

const VALID_CATS = new Set(["entrance", "interior", "furniture", "lighting"]);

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

  // GET /api/products?category=&manufacturer=&seller=
  router.get("/products", (req, res) => {
    const { category, manufacturer, seller } = req.query;
    const cat = typeof category === "string" && VALID_CATS.has(category) ? category : null;

    // Seller-specific lists are not cached (personalised)
    if (seller) {
      return res.json(stmts.getProductsBySellerSlug.all(seller));
    }

    const mfrSlug = typeof manufacturer === "string" ? manufacturer : null;
    const key = cacheKey("cat:products", cat, mfrSlug);

    const cached = cacheGet(key);
    if (cached) return res.json(cached);

    let rows: ProductRow[];
    if (cat && mfrSlug) {
      const mfr = stmts.getManufacturerBySlug.get(mfrSlug) as ManufacturerRow | undefined;
      if (!mfr) return res.json([]);
      rows = stmts.getProductsByCategoryAndManufacturer.all(cat, mfr.id) as ProductRow[];
    } else if (cat) {
      rows = stmts.getProductsByCategory.all(cat) as ProductRow[];
    } else {
      rows = stmts.getProducts.all() as ProductRow[];
    }

    cacheSet(key, rows);
    sendCached(res, rows);
  });

  // GET /api/products/search?q=&limit=
  router.get("/products/search", searchLimiter, (req, res) => {
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    if (!q || q.length < 2) return res.json([]);
    const limit = Math.min(50, Number(req.query.limit) || 20);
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
        discount = { percent: refLink.discount_percent, seller_email: refLink.seller_email };
        db.prepare("UPDATE sessions SET ref_seller_id = ? WHERE id = ?")
          .run(refLink.seller_id, req.sessionId);
      }
    }

    sendCached(res, { product, discount }, 30);
  });

  // Expose invalidation so seller mutations can clear stale cache
  (router as typeof router & { invalidateCache: (scope?: string) => void }).invalidateCache = invalidate;

  return router;
}
