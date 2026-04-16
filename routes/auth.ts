import { Router } from "express";
import bcrypt from "bcryptjs";
import type { RouteDeps, AuthRequest, UserRow } from "./_types.js";
import { validate, schemas } from "../lib/validate.js";
import { audit, clientIp } from "../lib/audit.js";
import { sendWelcome } from "../lib/email.js";
import { notifyNewSeller } from "../lib/telegram.js";

export function authRouter({ db, stmts, rotateSession, createAuthToken, authenticate }: RouteDeps) {
  const router = Router();

  router.post("/register", validate(schemas.register), async (req: AuthRequest, res) => {
    const { email, password } = req.body as { email: string; password: string };
    const ip = clientIp(req as Parameters<typeof clientIp>[0]);
    const hash = await bcrypt.hash(password, 12);

    try {
      const result = stmts.createUser.run(email, hash, "user", new Date().toISOString(), ip, "1.0");
      const userId = result.lastInsertRowid as number;
      rotateSession(req, res, userId);
      const token = createAuthToken(userId);
      const user = stmts.getUserById.get(userId);
      audit(db, { userId, action: "register", ip, requestId: req.requestId });
      sendWelcome(email).catch(() => {/* non-blocking */});
      res.json({ token, user });
    } catch {
      res.status(409).json({ error: "Email already registered" });
    }
  });

  router.post("/login", validate(schemas.login), async (req: AuthRequest, res) => {
    const { email, password } = req.body as { email: string; password: string };
    const ip = clientIp(req as Parameters<typeof clientIp>[0]);

    // ── Anomaly detection: IP-based failed login counter ────────────────────
    // Counts audit_log entries for this IP in last 15 min.
    // Blocks at 5+ failures — more targeted than the global rate limiter.
    const recentFails = (db.prepare(`
      SELECT COUNT(*) as c FROM audit_log
      WHERE action = 'login_fail' AND ip = ?
        AND created_at >= datetime('now', '-15 minutes')
    `).get(ip) as { c: number }).c;

    if (recentFails >= 5) {
      audit(db, { action: "ip_blocked", target: ip, ip, requestId: req.requestId });
      return res.status(429).json({ error: "Too many failed attempts. Try again in 15 minutes." });
    }

    const user = stmts.getUserByEmail.get(email) as UserRow | undefined;
    const fakeHash = "$2a$12$invalidhashfortimingnormalization.000000000000000000000";
    const passwordMatch = await bcrypt.compare(password, user?.password_hash ?? fakeHash);

    if (!user || !passwordMatch) {
      audit(db, { userId: user?.id, action: "login_fail", target: email, ip, requestId: req.requestId });
      return res.status(401).json({ error: "Invalid credentials" });
    }

    rotateSession(req, res, user.id);
    const token = createAuthToken(user.id);
    const safeUser = stmts.getUserById.get(user.id);
    audit(db, { userId: user.id, action: "login", ip, requestId: req.requestId });
    res.json({ token, user: safeUser });
  });

  router.get("/me", authenticate, (req: AuthRequest, res) => {
    res.json({ user: req.user });
  });

  router.post("/logout", authenticate, (req: AuthRequest, res) => {
    const ip = clientIp(req as Parameters<typeof clientIp>[0]);
    audit(db, { userId: req.user?.id, action: "logout", ip, requestId: req.requestId });
    res.clearCookie("sid");
    res.json({ ok: true });
  });

  // POST /api/auth/become-seller — self-service seller role upgrade
  router.post("/become-seller", authenticate, (req: AuthRequest, res) => {
    const userId = req.user!.id;
    const ip = clientIp(req as Parameters<typeof clientIp>[0]);
    if (req.user!.role !== "user") {
      return res.status(400).json({ error: "Already a seller or admin" });
    }
    db.prepare("UPDATE users SET role = 'seller' WHERE id = ?").run(userId);
    audit(db, { userId, action: "role_change", target: "seller", ip, requestId: req.requestId });
    notifyNewSeller(req.user!.email).catch(() => {});
    res.json({ ok: true });
  });

  // GET /api/auth/export — right to data portability (Закон РБ №99-З, ст. 10, пп. 1.3)
  // Returns all personal data held for this user as a JSON object.
  router.get("/export", authenticate, (req: AuthRequest, res) => {
    const userId = req.user!.id;
    const ip = clientIp(req as Parameters<typeof clientIp>[0]);
    audit(db, { userId, action: "data_export", ip, requestId: req.requestId });

    const user    = db.prepare("SELECT id, email, role, consent_given_at, consent_version, created_at FROM users WHERE id = ?").get(userId);
    const arViews = db.prepare("SELECT model_id, created_at FROM ar_views WHERE user_id = ?").all(userId);
    const reviews = db.prepare("SELECT product_id, rating, text, created_at FROM reviews WHERE user_id = ?").all(userId);
    const wishlist = db.prepare("SELECT product_id, created_at FROM wishlist WHERE user_id = ?").all(userId);
    const referrals = db.prepare("SELECT slug, model_id, discount_percent, created_at FROM referral_links WHERE seller_id = ?").all(userId);

    res.setHeader("Content-Disposition", `attachment; filename="ardesign-data-${userId}.json"`);
    res.json({
      exported_at: new Date().toISOString(),
      legal_basis: "Закон РБ №99-З от 07.05.2021, ст. 10 (право субъекта персональных данных)",
      account: user,
      ar_views: arViews,
      reviews,
      wishlist,
      referral_links: referrals,
    });
  });

  // DELETE /api/auth/account — right to erasure (Закон РБ №99-З, ст. 10)
  router.delete("/account", authenticate, (req: AuthRequest, res) => {
    const userId = req.user!.id;
    const ip = clientIp(req as Parameters<typeof clientIp>[0]);
    // Write audit record BEFORE deleting user (foreign key may cascade)
    audit(db, { userId, action: "account_delete", ip, requestId: req.requestId });
    db.transaction(() => {
      // Anonymise — do not hard-delete records that break referential integrity
      db.prepare("UPDATE reviews SET user_id = NULL WHERE user_id = ?").run(userId);
      db.prepare("UPDATE ar_views SET user_id = NULL WHERE user_id = ?").run(userId);
      // Soft-delete referral links (preserve click history/analytics)
      db.prepare("UPDATE referral_links SET is_active = 0 WHERE seller_id = ?").run(userId);
      // Anonymise AR history thumbnails
      db.prepare("DELETE FROM ar_history WHERE user_id = ?").run(userId);
      // Remove active sessions
      db.prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);
      // Finally remove the user row
      db.prepare("DELETE FROM users WHERE id = ?").run(userId);
    })();
    res.clearCookie("sid");
    res.json({ ok: true });
  });

  return router;
}
