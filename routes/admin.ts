import { Router } from "express";
import type { RouteDeps, AuthRequest } from "./_types.js";

export function adminRouter({ db, requireAdmin, parseId, dbCount }: RouteDeps) {
  const router = Router();

  // GET /api/admin/products
  router.get("/products", requireAdmin, (_req, res) => {
    const rows = db.prepare(`
      SELECT p.*, u.email as seller_email
      FROM products p LEFT JOIN users u ON u.id = p.seller_id
      ORDER BY p.created_at DESC
    `).all();
    res.json({ products: rows });
  });

  // POST /api/admin/products/:id/toggle
  router.post("/products/:id/toggle", requireAdmin, (req: AuthRequest, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid product id" });
    if (!db.prepare("SELECT id FROM products WHERE id = ?").get(id)) {
      return res.status(404).json({ error: "Product not found" });
    }
    const is_active = req.body.is_active ? 1 : 0;
    db.prepare("UPDATE products SET is_active = ? WHERE id = ?").run(is_active, id);
    res.json({ ok: true });
  });

  // GET /api/admin/stats
  router.get("/stats", requireAdmin, (_req, res) => {
    res.json({
      total_products:  dbCount("SELECT count(*) as c FROM products"),
      active_products: dbCount("SELECT count(*) as c FROM products WHERE is_active=1"),
      total_users:     dbCount("SELECT count(*) as c FROM users"),
      sellers:         dbCount("SELECT count(*) as c FROM users WHERE role='seller'"),
      ar_views_today:  dbCount("SELECT count(*) as c FROM ar_views WHERE date(created_at) = date('now')"),
      reviews_total:   dbCount("SELECT count(*) as c FROM reviews"),
    });
  });

  // GET /api/admin/audit?action=&limit=100
  router.get("/audit", requireAdmin, (req, res) => {
    const action = typeof req.query.action === "string" ? req.query.action : null;
    const limit  = Math.min(500, Number(req.query.limit) || 100);
    const rows = action
      ? db.prepare("SELECT * FROM audit_log WHERE action = ? ORDER BY created_at DESC LIMIT ?").all(action, limit)
      : db.prepare("SELECT * FROM audit_log ORDER BY created_at DESC LIMIT ?").all(limit);
    res.json(rows);
  });

  // GET /api/admin/security — threat summary: blocked IPs, login fail clusters
  router.get("/security", requireAdmin, (_req, res) => {
    const blockedIps = db.prepare(`
      SELECT target as ip, COUNT(*) as block_count, MAX(created_at) as last_seen
      FROM audit_log
      WHERE action = 'ip_blocked'
        AND created_at >= datetime('now', '-24 hours')
      GROUP BY target
      ORDER BY block_count DESC
      LIMIT 20
    `).all() as { ip: string; block_count: number; last_seen: string }[];

    const failClusters = db.prepare(`
      SELECT ip, COUNT(*) as fail_count, MAX(created_at) as last_seen
      FROM audit_log
      WHERE action = 'login_fail'
        AND created_at >= datetime('now', '-1 hour')
        AND ip IS NOT NULL
      GROUP BY ip
      HAVING fail_count >= 3
      ORDER BY fail_count DESC
      LIMIT 20
    `).all() as { ip: string; fail_count: number; last_seen: string }[];

    const totalFails24h = (db.prepare(`
      SELECT COUNT(*) as c FROM audit_log
      WHERE action = 'login_fail' AND created_at >= datetime('now', '-24 hours')
    `).get() as { c: number }).c;

    const totalBlocks24h = (db.prepare(`
      SELECT COUNT(*) as c FROM audit_log
      WHERE action = 'ip_blocked' AND created_at >= datetime('now', '-24 hours')
    `).get() as { c: number }).c;

    res.json({ blocked_ips: blockedIps, fail_clusters: failClusters, total_fails_24h: totalFails24h, total_blocks_24h: totalBlocks24h });
  });

  // GET /api/admin/cache-stats — LRU cache diagnostics
  router.get("/cache-stats", requireAdmin, (_req, res) => {
    const { catalogCache, feedCache } = require("../lib/cache.js") as typeof import("../lib/cache.js");
    res.json({
      catalog: catalogCache.stats(),
      feed: feedCache.stats(),
    });
  });

  return router;
}
