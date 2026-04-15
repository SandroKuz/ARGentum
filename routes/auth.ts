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

    const user = stmts.getUserByEmail.get(email) as UserRow | undefined;
    const fakeHash = "$2a$12$invalidhashfortimingnormalization.000000000000000000000";
    const passwordMatch = await bcrypt.compare(password, user?.password_hash ?? fakeHash);

    if (!user || !passwordMatch) {
      // Log failed login attempt (throttle analysis, intrusion detection)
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
