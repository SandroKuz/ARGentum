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

  // POST /api/ar-view
  router.post("/ar-view", optionalAuth, (req: AuthRequest, res) => {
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
