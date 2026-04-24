import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import type { RouteDeps, AuthRequest, UserRow } from "./_types.js";

// ─── Schemas ──────────────────────────────────────────────────────────────────
const RegisterSchema = z.object({
  email:    z.string().email().max(254).toLowerCase(),
  password: z.string().min(8).max(128),
  consent:  z.literal(true, { error: "Необходимо принять условия обработки персональных данных (99-З)" }),
  role:     z.enum(["user", "seller"]).optional().default("user"),
});

const LoginSchema = z.object({
  email:    z.string().email().max(254),
  password: z.string().min(1).max(128),
});

// Extracts Zod first-error message as { error } with 422
function zodFail(res: import("express").Response, err: z.ZodError) {
  const msg = err.issues[0]?.message ?? "Validation error";
  return res.status(422).json({ error: msg });
}

export function authRouter({ db, stmts, rotateSession, createAuthToken, authenticate }: RouteDeps) {
  const router = Router();

  router.post("/register", async (req: AuthRequest, res) => {
    const parsed = RegisterSchema.safeParse(req.body);
    if (!parsed.success) return zodFail(res, parsed.error);
    const { email, password, role } = parsed.data;

    const hash = await bcrypt.hash(password, 12);
    try {
      const clientIp = (req.headers["x-forwarded-for"] as string)?.split(",")[0].trim() || req.socket.remoteAddress || "";
      const result = stmts.createUser.run(email, hash, role, new Date().toISOString(), clientIp, "1.0");
      const userId = result.lastInsertRowid as number;
      rotateSession(req, res, userId);
      const token = createAuthToken(userId);
      const user = stmts.getUserById.get(userId);
      res.json({ token, user });
    } catch {
      res.status(409).json({ error: "Email already registered" });
    }
  });

  router.post("/login", async (req: AuthRequest, res) => {
    const parsed = LoginSchema.safeParse(req.body);
    if (!parsed.success) return zodFail(res, parsed.error);
    const { email, password } = parsed.data;

    const user = stmts.getUserByEmail.get(email) as UserRow | undefined;
    const fakeHash = "$2a$12$invalidhashfortimingnormalization.000000000000000000000";
    const passwordMatch = await bcrypt.compare(password, user?.password_hash ?? fakeHash);

    if (!user || !passwordMatch) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    rotateSession(req, res, user.id);
    const token = createAuthToken(user.id);
    const safeUser = stmts.getUserById.get(user.id);
    res.json({ token, user: safeUser });
  });

  router.get("/me", authenticate, (req: AuthRequest, res) => {
    res.json(req.user);
  });

  router.post("/logout", (req: AuthRequest, res) => {
    res.clearCookie("sid");
    res.json({ ok: true });
  });

  // DELETE /api/auth/account — right to erasure (Закон РБ №99-З, ст. 10)
  router.delete("/account", authenticate, (req: AuthRequest, res) => {
    const userId = req.user!.id;
    db.transaction(() => {
      db.prepare("UPDATE reviews SET user_id = NULL WHERE user_id = ?").run(userId);
      db.prepare("DELETE FROM referral_links WHERE seller_id = ?").run(userId);
      db.prepare("DELETE FROM ar_views WHERE user_id = ?").run(userId);
      db.prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);
      db.prepare("DELETE FROM users WHERE id = ?").run(userId);
    })();
    res.clearCookie("sid");
    res.json({ ok: true });
  });

  return router;
}
