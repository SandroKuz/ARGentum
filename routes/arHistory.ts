/**
 * /api/ar-history — store and retrieve user's AR snapshots.
 * Allows replaying exact product AR sessions.
 */
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import type { RouteDeps, AuthRequest } from "./_types.js";

const saveLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  message: { error: "Too many save requests" },
});

export function arHistoryRouter({ db, authenticate, parseId }: RouteDeps) {
  const router = Router();

  // GET /api/ar-history — user's saved AR snapshots (most recent first)
  router.get("/", authenticate, (req: AuthRequest, res) => {
    const rows = db.prepare(`
      SELECT h.id, h.product_id, p.name as product_name, h.created_at
      FROM ar_history h
      JOIN products p ON p.id = h.product_id
      WHERE h.user_id = ?
      ORDER BY h.created_at DESC
      LIMIT 50
    `).all(req.user!.id);
    res.json(rows);
  });

  // POST /api/ar-history — save a new snapshot
  router.post("/", saveLimiter, authenticate, (req: AuthRequest, res) => {
    const id        = typeof req.body.id         === "string" ? req.body.id.slice(0, 64) : null;
    const productId = parseId(req.body.product_id);
    const thumbnail = typeof req.body.thumbnail  === "string" ? req.body.thumbnail : null;

    if (!id || !productId || !thumbnail) {
      return res.status(400).json({ error: "id, product_id, thumbnail required" });
    }
    if (thumbnail.length > 400_000) { // ~300KB base64
      return res.status(400).json({ error: "thumbnail too large" });
    }

    // Verify product exists
    const product = db.prepare("SELECT id FROM products WHERE id = ? AND is_active = 1").get(productId);
    if (!product) return res.status(404).json({ error: "Product not found" });

    db.prepare(`
      INSERT OR IGNORE INTO ar_history (id, user_id, product_id, thumbnail, ar_state)
      VALUES (?, ?, ?, ?, '{}')
    `).run(id, req.user!.id, productId, thumbnail);

    res.json({ ok: true });
  });

  // DELETE /api/ar-history/:id
  router.delete("/:id", authenticate, (req: AuthRequest, res) => {
    const id = typeof req.params.id === "string" ? req.params.id.slice(0, 64) : null;
    if (!id) return res.status(400).json({ error: "Invalid id" });
    db.prepare("DELETE FROM ar_history WHERE id = ? AND user_id = ?").run(id, req.user!.id);
    res.json({ ok: true });
  });

  return router;
}
