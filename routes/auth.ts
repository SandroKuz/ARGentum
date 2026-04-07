import { Router } from "express";
import bcrypt from "bcryptjs";
import type { RouteDeps, AuthRequest, UserRow } from "./_types.js";

export function authRouter({ stmts, rotateSession, createAuthToken, authenticate }: RouteDeps) {
  const router = Router();

  router.post("/register", async (req: AuthRequest, res) => {
    const { email, password, role } = req.body;
    if (!email || !password) return res.status(400).json({ error: "Email and password required" });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email))) {
      return res.status(400).json({ error: "Invalid email format" });
    }
    if (String(password).length < 8) return res.status(400).json({ error: "Password must be at least 8 characters" });

    const userRole: "user" | "seller" = role === "seller" ? "seller" : "user";
    const hash = await bcrypt.hash(password, 12);

    try {
      const clientIp = (req.headers["x-forwarded-for"] as string)?.split(",")[0].trim() || req.socket.remoteAddress || "";
      const result = stmts.createUser.run(email, hash, userRole, new Date().toISOString(), clientIp, "1.0");
      const userId = result.lastInsertRowid as number;
      rotateSession(req, res, userId);
      const token = createAuthToken(userId);
      const user = stmts.getUserById.get(userId);
      res.json({ token, user });
    } catch {
      res.status(400).json({ error: "Registration failed. Check your data and try again." });
    }
  });

  router.post("/login", async (req: AuthRequest, res) => {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: "Email and password required" });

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
    res.json({ user: req.user });
  });

  router.post("/logout", (req: AuthRequest, res) => {
    // Clear the session cookie
    res.clearCookie("sid");
    res.json({ ok: true });
  });

  return router;
}
