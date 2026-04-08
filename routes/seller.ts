import { Router } from "express";
import { createHmac } from "crypto";
import { randomUUID } from "crypto";
import type { RouteDeps, AuthRequest } from "./_types.js";

const MESHY_API = "https://api.meshy.ai/openapi/v2";

export function sellerRouter({ db, stmts, authenticate, parseId, MESHY_API_KEY, JWT_SECRET }: RouteDeps) {
  const router = Router();

  // Seller-only guard
  function requireSeller(req: AuthRequest, res: import("express").Response, next: import("express").NextFunction) {
    if (req.user?.role !== "seller" && req.user?.role !== "admin") {
      return res.status(403).json({ error: "Forbidden" });
    }
    next();
  }

  // GET /api/seller/stats — real analytics for dashboard
  router.get("/stats", authenticate, requireSeller, (req: AuthRequest, res) => {
    const sellerId = req.user!.id;
    const totalProducts = (db.prepare(
      "SELECT count(*) as c FROM products WHERE seller_id = ? AND is_active = 1"
    ).get(sellerId) as { c: number }).c;
    const productsWithModel = (db.prepare(
      "SELECT count(*) as c FROM products WHERE seller_id = ? AND is_active = 1 AND model_url IS NOT NULL"
    ).get(sellerId) as { c: number }).c;
    const arViewsTotal = (db.prepare(
      "SELECT count(*) as c FROM ar_views av JOIN products p ON p.id = av.model_id WHERE p.seller_id = ?"
    ).get(sellerId) as { c: number }).c;
    const arViewsWeek = (db.prepare(
      "SELECT count(*) as c FROM ar_views av JOIN products p ON p.id = av.model_id WHERE p.seller_id = ? AND av.created_at >= datetime('now', '-7 days')"
    ).get(sellerId) as { c: number }).c;
    const arViewsPrevWeek = (db.prepare(
      "SELECT count(*) as c FROM ar_views av JOIN products p ON p.id = av.model_id WHERE p.seller_id = ? AND av.created_at >= datetime('now', '-14 days') AND av.created_at < datetime('now', '-7 days')"
    ).get(sellerId) as { c: number }).c;
    const weekChange = arViewsPrevWeek > 0
      ? Math.round(((arViewsWeek - arViewsPrevWeek) / arViewsPrevWeek) * 100)
      : arViewsWeek > 0 ? 100 : 0;

    res.json({
      total_products: totalProducts,
      products_with_model: productsWithModel,
      ar_views_total: arViewsTotal,
      ar_views_week: arViewsWeek,
      ar_views_week_change: weekChange,
    });
  });

  // GET /api/seller/api-key
  router.get("/api-key", authenticate, requireSeller, (req: AuthRequest, res) => {
    const key = "dsar_live_" + createHmac("sha256", JWT_SECRET)
      .update(String(req.user!.id))
      .digest("hex")
      .slice(0, 24);
    res.json({ api_key: key });
  });

  // POST /api/seller/generate-3d
  router.post("/generate-3d", authenticate, requireSeller, async (req: AuthRequest, res) => {
    if (!MESHY_API_KEY) return res.status(503).json({ error: "3D generation not configured" });
    const { image_url } = req.body;
    if (!image_url || typeof image_url !== "string") return res.status(400).json({ error: "image_url required" });

    try {
      const r = await fetch(`${MESHY_API}/image-to-3d`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${MESHY_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ image_url, enable_pbr: true, should_remesh: true }),
      });
      const data = await r.json() as { result: string };
      res.json({ task_id: data.result });
    } catch {
      res.status(502).json({ error: "Meshy API unavailable" });
    }
  });

  // GET /api/seller/generate-3d/:task_id
  router.get("/generate-3d/:task_id", authenticate, requireSeller, async (req: AuthRequest, res) => {
    if (!MESHY_API_KEY) return res.status(503).json({ error: "3D generation not configured" });
    try {
      const r = await fetch(`${MESHY_API}/image-to-3d/${req.params.task_id}`, {
        headers: { "Authorization": `Bearer ${MESHY_API_KEY}` },
      });
      const data = await r.json() as { status: string; model_urls?: { glb: string } };
      res.json({ status: data.status, model_url: data.model_urls?.glb || null });
    } catch {
      res.status(502).json({ error: "Meshy API unavailable" });
    }
  });

  // POST /api/seller/products  — create product after 3D generation
  router.post("/products", authenticate, requireSeller, (req: AuthRequest, res) => {
    const { name, price, category, model_url, thumbnail_url, width_mm, height_mm, depth_mm } = req.body;
    if (!name || typeof name !== "string") return res.status(400).json({ error: "name required" });
    if (!model_url || typeof model_url !== "string") return res.status(400).json({ error: "model_url required" });
    const priceNum = Number(price);
    if (!priceNum || priceNum <= 0) return res.status(400).json({ error: "price must be positive" });
    const cat = category === "entrance" || category === "interior" ? category : "interior";

    const result = db.prepare(`
      INSERT INTO products (name, price, category, model_url, thumbnail_url,
        width_mm, height_mm, depth_mm, seller_id, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `).run(
      name.trim(),
      priceNum,
      cat,
      model_url,
      thumbnail_url || null,
      Number(width_mm) || 2000,
      Number(height_mm) || 900,
      Number(depth_mm) || 80,
      req.user!.id,
    );
    res.json({ id: result.lastInsertRowid });
  });

  // POST /api/referrals
  router.post("/referrals", authenticate, requireSeller, (req: AuthRequest, res) => {
    const modelId = parseId(req.body.model_id);
    if (!modelId) return res.status(400).json({ error: "model_id required" });

    const product = db.prepare(
      "SELECT id FROM products WHERE id = ? AND (seller_id = ? OR ? = 'admin') AND is_active = 1"
    ).get(modelId, req.user!.id, req.user!.role);
    if (!product) return res.status(404).json({ error: "Product not found" });

    const slug = `ref_${req.user!.id}_${modelId}_${randomUUID().slice(0, 8)}`;
    const dp = Math.min(Math.max(Number(req.body.discount_percent) || 0, 0), 50);

    try {
      db.prepare("INSERT INTO referral_links (seller_id, model_id, slug, discount_percent) VALUES (?, ?, ?, ?)").run(req.user!.id, modelId, slug, dp);
      res.json({ slug, url: `/model/${modelId}?ref=${slug}` });
    } catch {
      res.status(409).json({ error: "Could not create referral link" });
    }
  });

  return router;
}
