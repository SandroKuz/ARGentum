/**
 * Referral link management for sellers.
 *
 * GET  /api/referrals            — list my links with click stats
 * POST /api/referrals            — create link { product_id, discount_percent? }
 * DELETE /api/referrals/:id      — deactivate link (soft-delete)
 * GET  /api/referrals/resolve/:slug — resolve slug → { product_id, discount_percent }
 *
 * Shareable URL pattern: /s/{sellerEmailSlug}/{productId}?ref={slug}
 */
import { Router } from "express";
import { randomBytes } from "crypto";
import type { RouteDeps, AuthRequest } from "./_types.js";
import type { Response, NextFunction } from "express";

function emailToSlug(email: string) {
  return email.toLowerCase().replace(/@/g, "-").replace(/\./g, "-");
}

export function referralsRouter({ db, authenticate, parseId }: RouteDeps) {
  const router = Router();

  function requireSeller(req: AuthRequest, res: Response, next: NextFunction) {
    if (req.user?.role !== "seller" && req.user?.role !== "admin") {
      return res.status(403).json({ error: "Sellers only" });
    }
    next();
  }

  /** GET /api/referrals */
  router.get("/", authenticate, requireSeller, (req: AuthRequest, res: Response) => {
    const sellerId = req.user!.id;
    const rows = db.prepare(`
      SELECT rl.id, rl.slug, rl.discount_percent, rl.is_active, rl.created_at,
             p.id as product_id, p.name as product_name, p.thumbnail_url,
             (SELECT count(*) FROM ar_views av WHERE av.session_id LIKE '%ref=' || rl.slug || '%') as clicks
      FROM referral_links rl
      JOIN products p ON p.id = rl.model_id
      WHERE rl.seller_id = ?
      ORDER BY rl.created_at DESC
    `).all(sellerId);
    res.json(rows);
  });

  /** POST /api/referrals */
  router.post("/", authenticate, requireSeller, (req: AuthRequest, res: Response) => {
    const sellerId = req.user!.id;
    const productId = parseId(req.body?.product_id);
    if (!productId) return res.status(400).json({ error: "product_id required" });

    const discountPercent = Math.min(100, Math.max(0, Number(req.body?.discount_percent) || 0));

    // Verify product belongs to seller
    const product = db.prepare(
      "SELECT id, name FROM products WHERE id = ? AND seller_id = ? AND is_active = 1"
    ).get(productId, sellerId) as { id: number; name: string } | undefined;
    if (!product) return res.status(404).json({ error: "Product not found" });

    const slug = randomBytes(5).toString("hex"); // 10-char URL-safe slug
    const { lastInsertRowid } = db.prepare(
      "INSERT INTO referral_links (seller_id, model_id, slug, discount_percent) VALUES (?, ?, ?, ?)"
    ).run(sellerId, productId, slug, discountPercent);

    const sellerSlug = emailToSlug(req.user!.email);
    res.status(201).json({
      id: Number(lastInsertRowid),
      slug,
      discount_percent: discountPercent,
      product_id: productId,
      product_name: product.name,
      share_url: `/s/${sellerSlug}/${productId}?ref=${slug}`,
    });
  });

  /** DELETE /api/referrals/:id */
  router.delete("/:id", authenticate, requireSeller, (req: AuthRequest, res: Response) => {
    const sellerId = req.user!.id;
    const linkId = parseId(req.params.id);
    if (!linkId) return res.status(400).json({ error: "invalid id" });

    const { changes } = db.prepare(
      "UPDATE referral_links SET is_active = 0 WHERE id = ? AND seller_id = ?"
    ).run(linkId, sellerId);
    if (!changes) return res.status(404).json({ error: "Not found" });
    res.json({ ok: true });
  });

  /** GET /api/referrals/resolve/:slug (public — used by ModelPage to apply discount) */
  router.get("/resolve/:slug", (req, res: Response) => {
    const row = db.prepare(`
      SELECT rl.slug, rl.discount_percent, rl.model_id as product_id,
             p.name as product_name, u.email as seller_email
      FROM referral_links rl
      JOIN products p ON p.id = rl.model_id
      JOIN users u ON u.id = rl.seller_id
      WHERE rl.slug = ? AND rl.is_active = 1
    `).get(req.params.slug) as {
      slug: string; discount_percent: number; product_id: number;
      product_name: string; seller_email: string;
    } | undefined;

    if (!row) return res.status(404).json({ error: "Link not found or inactive" });
    res.json({
      slug: row.slug,
      discount_percent: row.discount_percent,
      product_id: row.product_id,
      product_name: row.product_name,
      seller_slug: emailToSlug(row.seller_email),
    });
  });

  return router;
}
