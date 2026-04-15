import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import type { RouteDeps, AuthRequest, SafeUserRow } from "./_types.js";

export function arRouter({ db, stmts, optionalAuth, authenticate, parseId, countArViews, FREE_AR_LIMIT }: RouteDeps) {
  const router = Router();

  // GET /api/quota
  router.get("/quota", optionalAuth, (req: AuthRequest, res) => {
    const user = req.user;
    if (user?.plan === "pro") {
      return res.json({ plan: "pro", used: 0, limit: null, remaining: null });
    }
    const used = countArViews(user ?? null, req.sessionId!);
    const credits = user?.ar_credits ?? 0;
    const effectiveLimit = FREE_AR_LIMIT + credits;
    res.json({
      plan: user?.plan || "free",
      used,
      limit: effectiveLimit,
      remaining: Math.max(0, effectiveLimit - used),
      ar_credits: credits,
    });
  });

  // GET /api/ar/recent — anonymized live activity feed for social proof (no auth required)
  router.get("/ar/recent", (req, res) => {
    // Return last 10 AR views with product name, anonymized city (from email domain, always "Беларусь")
    // No personal data exposed — email is not returned
    const rows = db.prepare(`
      SELECT p.name as product_name, p.category,
             av.created_at,
             CASE WHEN u.email IS NOT NULL
               THEN SUBSTR(u.email, 1, 1) || '***'
               ELSE 'Гость'
             END as user_hint
      FROM ar_views av
      JOIN products p ON p.id = av.model_id
      LEFT JOIN users u ON u.id = av.user_id
      WHERE p.is_active = 1
        AND av.model_id > 0
      ORDER BY av.created_at DESC
      LIMIT 10
    `).all() as { product_name: string; category: string; created_at: string; user_hint: string }[];

    // Compute "minutes ago" server-side to avoid timezone issues
    const now = Date.now();
    const result = rows.map(r => ({
      product_name: r.product_name,
      category: r.category,
      minutes_ago: Math.max(1, Math.round((now - new Date(r.created_at).getTime()) / 60000)),
    }));

    res.json(result);
  });

  // POST /api/ar-views (also kept as /ar-view for backwards compatibility)
  router.post("/ar-views", optionalAuth, (req: AuthRequest, res) => {
    const modelId = parseId(req.body.model_id);
    if (!modelId) return res.status(400).json({ error: "model_id must be a positive integer" });
    if (!stmts.checkProductActive.get(modelId)) return res.status(404).json({ error: "Product not found" });

    const user = req.user;
    if (user?.plan === "pro") {
      stmts.insertArView.run(req.sessionId, user.id, modelId);
      return res.json({ allowed: true, plan: "pro" });
    }

    const used = countArViews(user ?? null, req.sessionId!);
    const credits = user?.ar_credits ?? 0;
    const effectiveLimit = FREE_AR_LIMIT + credits;

    if (used >= effectiveLimit) {
      return res.status(402).json({ allowed: false, error: "quota_exceeded", used, limit: effectiveLimit });
    }

    stmts.insertArView.run(req.sessionId, user?.id ?? null, modelId);
    res.json({ allowed: true, plan: "free", used: used + 1, limit: effectiveLimit, remaining: effectiveLimit - used - 1 });
  });

  // POST /api/referral-bonus — atomic transaction prevents race conditions
  const bonusLimiter = rateLimit({
    windowMs: 24 * 60 * 60 * 1000,
    max: 2,
    message: { error: "Bonus limit reached for today" },
  });

  router.post("/referral-bonus", bonusLimiter, authenticate, (req: AuthRequest, res) => {
    const bonus = 5;
    const MAX_CREDITS = 50;
    const user = req.user as SafeUserRow;

    if ((user.ar_credits ?? 0) >= MAX_CREDITS) {
      return res.status(400).json({ error: "Maximum bonus credits reached" });
    }

    const today = new Date().toISOString().slice(0, 10);
    let claimed = false;

    db.transaction(() => {
      if (stmts.checkBonusToday.get(user.id, today)) { claimed = true; return; }
      stmts.insertBonusView.run(req.sessionId, user.id, -999);
      stmts.creditBonus.run(bonus, MAX_CREDITS, user.id);
    })();

    if (claimed) return res.status(409).json({ error: "Bonus already claimed today" });
    res.json({ ok: true, bonus, message: `+${bonus} AR просмотров добавлено` });
  });

  return router;
}
