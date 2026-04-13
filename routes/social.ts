import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import type { RouteDeps, AuthRequest, ReviewRow } from "./_types.js";

// Ensure wishlist table
function ensureWishlistTable(db: import("better-sqlite3").Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS wishlist (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, product_id)
    );
    CREATE INDEX IF NOT EXISTS idx_wishlist_user ON wishlist(user_id);
  `);
}

interface ReviewStats { count: number; avg: number | null; ar_count: number; }

export function socialRouter({ db, stmts, optionalAuth, authenticate, parseId, dbCount }: RouteDeps) {
  const router = Router();
  ensureWishlistTable(db);

  const reviewLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 5, message: { error: "Too many reviews submitted" } });
  const voteLimiter   = rateLimit({ windowMs: 60 * 60 * 1000, max: 20, message: { error: "Too many votes" } });

  // ── Wishlist (authenticated) ──────────────────────────────────────────────
  // GET /api/wishlist
  router.get("/wishlist", authenticate, (req: AuthRequest, res) => {
    const rows = db.prepare(`
      SELECT p.id, p.name, p.price, p.category, p.thumbnail_url, p.model_url, p.width_mm, p.height_mm
      FROM wishlist w JOIN products p ON p.id = w.product_id
      WHERE w.user_id = ? AND p.is_active = 1
      ORDER BY w.created_at DESC
    `).all(req.user!.id);
    res.json({ items: rows });
  });

  // POST /api/wishlist  { product_id }
  router.post("/wishlist", authenticate, (req: AuthRequest, res) => {
    const productId = parseId(req.body.product_id);
    if (!productId) return res.status(400).json({ error: "product_id required" });
    if (!db.prepare("SELECT id FROM products WHERE id = ? AND is_active = 1").get(productId)) {
      return res.status(404).json({ error: "Product not found" });
    }
    db.prepare("INSERT OR IGNORE INTO wishlist (user_id, product_id) VALUES (?, ?)").run(req.user!.id, productId);
    res.json({ ok: true });
  });

  // DELETE /api/wishlist/:productId
  router.delete("/wishlist/:productId", authenticate, (req: AuthRequest, res) => {
    const productId = parseId(req.params.productId);
    if (!productId) return res.status(400).json({ error: "Invalid product id" });
    db.prepare("DELETE FROM wishlist WHERE user_id = ? AND product_id = ?").run(req.user!.id, productId);
    res.json({ ok: true });
  });

  // GET /api/products/:id/reviews
  router.get("/products/:id/reviews", (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid product id" });

    const rows = db.prepare(`
      SELECT r.id, r.rating, r.text, r.ar_used, r.created_at, u.email as user_email
      FROM reviews r LEFT JOIN users u ON u.id = r.user_id
      WHERE r.product_id = ? ORDER BY r.created_at DESC LIMIT 50
    `).all(id);

    const masked = (rows as ReviewRow[]).map(r => ({
      ...r,
      user_email: r.user_email
        ? r.user_email.replace(/^(.{2}).*?(@.{1}).*?(\..*?)$/, "$1***$2***$3")
        : "Аноним",
    }));

    const stats = db.prepare(
      "SELECT COUNT(*) as count, AVG(rating) as avg, SUM(ar_used) as ar_count FROM reviews WHERE product_id = ?"
    ).get(id) as ReviewStats;

    res.json({ reviews: masked, stats: { count: stats.count, avg: +(stats.avg || 0).toFixed(1), ar_count: stats.ar_count } });
  });

  // POST /api/products/:id/reviews
  router.post("/products/:id/reviews", reviewLimiter, optionalAuth, (req: AuthRequest, res) => {
    const productId = parseId(req.params.id);
    if (!productId) return res.status(400).json({ error: "Invalid product id" });

    const { rating, text, ar_used } = req.body;
    const ratingNum = Number.isInteger(Number(rating)) ? Number(rating) : 0;
    if (ratingNum < 1 || ratingNum > 5) return res.status(400).json({ error: "rating must be 1–5" });

    const sanitizedText = text ? String(text).replace(/<[^>]*>/g, "").trim().slice(0, 500) : null;
    if (!stmts.checkProductActive.get(productId)) return res.status(404).json({ error: "Product not found" });

    const existing = req.user
      ? stmts.checkReviewByUser.get(productId, req.user.id)
      : stmts.checkReviewBySession.get(productId, req.sessionId);
    if (existing) return res.status(409).json({ error: "already_reviewed" });

    const result = db.prepare(
      "INSERT INTO reviews (product_id, user_id, session_id, rating, text, ar_used) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(productId, req.user?.id ?? null, req.sessionId, ratingNum, sanitizedText, ar_used ? 1 : 0);

    res.json({ id: result.lastInsertRowid, ok: true });
  });

  // GET /api/votes?a=&b=
  router.get("/votes", (req, res) => {
    const a = parseId(req.query.a);
    const b = parseId(req.query.b);
    if (!a || !b) return res.status(400).json({ error: "a and b must be positive integers" });
    const [minId, maxId] = [Math.min(a, b), Math.max(a, b)];
    res.json({
      a: dbCount("SELECT COUNT(*) as c FROM votes WHERE product_a=? AND product_b=? AND choice='a'", minId, maxId),
      b: dbCount("SELECT COUNT(*) as c FROM votes WHERE product_a=? AND product_b=? AND choice='b'", minId, maxId),
    });
  });

  // POST /api/votes
  router.post("/votes", voteLimiter, (req: AuthRequest, res) => {
    const vA = parseId(req.body.a);
    const vB = parseId(req.body.b);
    const { choice } = req.body;
    if (!vA || !vB || vA === vB || !["a", "b"].includes(String(choice))) {
      return res.status(400).json({ error: "Invalid vote parameters" });
    }
    const [minId, maxId] = [Math.min(vA, vB), Math.max(vA, vB)];
    const existing = db.prepare("SELECT id FROM votes WHERE product_a=? AND product_b=? AND session_id=?").get(minId, maxId, req.sessionId);
    if (existing) return res.status(409).json({ error: "already_voted" });
    db.prepare("INSERT INTO votes (product_a, product_b, choice, session_id) VALUES (?,?,?,?)").run(minId, maxId, choice, req.sessionId);
    res.json({
      ok: true,
      a: dbCount("SELECT COUNT(*) as c FROM votes WHERE product_a=? AND product_b=? AND choice='a'", minId, maxId),
      b: dbCount("SELECT COUNT(*) as c FROM votes WHERE product_a=? AND product_b=? AND choice='b'", minId, maxId),
    });
  });

  return router;
}
