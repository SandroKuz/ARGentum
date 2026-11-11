/**
 * /api/admin/staff — кабинет владельца: помощники и их права.
 * ВСЕ эндпоинты только для владельца (requireOwner). Владельца менять нельзя.
 * Право `staff` выдать нельзя. Каждое изменение пишется в audit_log.
 */
import { Router } from "express";
import rateLimit from "express-rate-limit";
import type { RouteDeps, AuthRequest } from "./_types.js";
import { audit, clientIp } from "../lib/audit.js";
import { isOwner, getPermissions } from "../lib/staff.js";
import { PERMISSION_KEYS, isPermission, type Permission } from "../src/lib/permissions.js";

interface UserLite {
  id: number; email: string; role: string;
  is_owner: number | null; telegram_id: number | null; prev_role: string | null;
}

export function staffRouter({ db, requireOwner, parseId }: RouteDeps) {
  const router = Router();

  const mutLimiter = process.env.DISABLE_RATE_LIMIT === "1"
    ? (_q: unknown, _r: unknown, next: () => void) => next()
    : rateLimit({ windowMs: 60 * 1000, max: 20, message: { error: "Слишком много изменений — подождите минуту" } });

  const SELECT_USER = "SELECT id, email, role, is_owner, telegram_id, prev_role FROM users";
  const ip = (req: AuthRequest) => clientIp(req as Parameters<typeof clientIp>[0]);

  /** Валидация массива прав. Возвращает список или строку-ошибку. */
  function parsePerms(raw: unknown): Permission[] | string {
    if (!Array.isArray(raw)) return "permissions должен быть массивом";
    const out = new Set<Permission>();
    for (const p of raw) {
      if (p === "staff") return "Право «staff» выдать нельзя — оно только у владельца";
      if (!isPermission(p)) return `Неизвестное право: ${String(p).slice(0, 40)}`;
      out.add(p);
    }
    return [...out];
  }

  function setPerms(userId: number, perms: Permission[], grantedBy: number) {
    db.prepare("DELETE FROM staff_permissions WHERE user_id = ?").run(userId);
    const ins = db.prepare("INSERT INTO staff_permissions (user_id, permission, granted_by) VALUES (?, ?, ?)");
    for (const p of perms) ins.run(userId, p, grantedBy);
  }

  // GET /api/admin/staff — помощники (admin, не владелец) + их права
  router.get("/", requireOwner, (_req, res) => {
    const admins = db.prepare(`${SELECT_USER} WHERE role = 'admin' ORDER BY id`).all() as UserLite[];
    const staff = admins
      .filter(u => !isOwner(u))
      .map(u => ({
        id: u.id, email: u.email, prev_role: u.prev_role,
        permissions: getPermissions(db, u),
      }));
    res.json({ staff, available: PERMISSION_KEYS });
  });

  // POST /api/admin/staff { email, permissions[] } — назначить существующего пользователя
  router.post("/", mutLimiter, requireOwner, (req: AuthRequest, res) => {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase().slice(0, 200) : "";
    if (!email) return res.status(400).json({ error: "Укажите email пользователя" });
    const perms = parsePerms(req.body?.permissions ?? []);
    if (typeof perms === "string") return res.status(400).json({ error: perms });

    const target = db.prepare(`${SELECT_USER} WHERE LOWER(email) = ?`).get(email) as UserLite | undefined;
    if (!target) return res.status(404).json({ error: "Пользователь с таким email не найден — пусть сначала зарегистрируется" });
    if (target.is_owner === 1 || isOwner(target)) return res.status(403).json({ error: "Владельца менять нельзя" });
    if (target.id === req.user!.id) return res.status(400).json({ error: "Нельзя назначить самого себя" });

    db.transaction(() => {
      if (target.role !== "admin") {
        db.prepare("UPDATE users SET role = 'admin', prev_role = ? WHERE id = ?").run(target.role, target.id);
      }
      setPerms(target.id, perms, req.user!.id);
    })();
    audit(db, {
      userId: req.user!.id, action: "staff_appoint", ip: ip(req), requestId: req.requestId,
      target: `user#${target.id} ${target.email} (was ${target.role}): [${perms.join(",")}]`,
    });
    res.status(201).json({ ok: true, id: target.id, permissions: perms });
  });

  // PATCH /api/admin/staff/:id { permissions[] } — заменить набор прав
  router.patch("/:id", mutLimiter, requireOwner, (req: AuthRequest, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid id" });
    const perms = parsePerms(req.body?.permissions);
    if (typeof perms === "string") return res.status(400).json({ error: perms });

    const target = db.prepare(`${SELECT_USER} WHERE id = ?`).get(id) as UserLite | undefined;
    if (!target) return res.status(404).json({ error: "Пользователь не найден" });
    if (isOwner(target) || target.is_owner === 1) return res.status(403).json({ error: "Владельца менять нельзя" });
    if (target.role !== "admin") return res.status(400).json({ error: "Пользователь не помощник" });

    const before = getPermissions(db, target);
    db.transaction(() => setPerms(id, perms, req.user!.id))();
    audit(db, {
      userId: req.user!.id, action: "staff_permissions", ip: ip(req), requestId: req.requestId,
      target: `user#${id} ${target.email}: [${before.join(",")}] -> [${perms.join(",")}]`,
    });
    res.json({ ok: true, permissions: perms });
  });

  // DELETE /api/admin/staff/:id — отозвать: роль назад (prev_role: user/seller), права удалить
  router.delete("/:id", mutLimiter, requireOwner, (req: AuthRequest, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid id" });
    const target = db.prepare(`${SELECT_USER} WHERE id = ?`).get(id) as UserLite | undefined;
    if (!target) return res.status(404).json({ error: "Пользователь не найден" });
    if (isOwner(target) || target.is_owner === 1) return res.status(403).json({ error: "Владельца менять нельзя" });
    if (target.role !== "admin") return res.status(400).json({ error: "Пользователь не помощник" });

    const restored = target.prev_role === "seller" ? "seller" : "user";
    db.transaction(() => {
      db.prepare("UPDATE users SET role = ?, prev_role = NULL WHERE id = ?").run(restored, id);
      db.prepare("DELETE FROM staff_permissions WHERE user_id = ?").run(id);
    })();
    audit(db, {
      userId: req.user!.id, action: "staff_revoke", ip: ip(req), requestId: req.requestId,
      target: `user#${id} ${target.email}: admin -> ${restored}`,
    });
    res.json({ ok: true, role: restored });
  });

  return router;
}
