/**
 * Владелец и помощники: isOwner / getPermissions / hasPermission.
 *
 * Владелец = admin, у которого email == FOUNDER_EMAIL (без регистра) ИЛИ
 * telegram_id == TELEGRAM_CHAT_ID ИЛИ users.is_owner = 1. Роль admin обязательна:
 * иначе тот, кто успел зарегистрировать чужой FOUNDER_EMAIL паролем (роль user),
 * стал бы владельцем. Помощник = admin, не владелец; права — в staff_permissions.
 */
import type Database from "better-sqlite3";
import { PERMISSION_KEYS, type Permission } from "../src/lib/permissions.js";

export interface OwnerCandidate {
  role?: string | null;
  email?: string | null;
  telegram_id?: number | null;
  is_owner?: number | null;
}

function founderEnv() {
  return {
    email: (process.env.FOUNDER_EMAIL ?? "").trim().toLowerCase(),
    tgId: Number(process.env.TELEGRAM_CHAT_ID || 0),
  };
}

export function isOwner(user: OwnerCandidate | null | undefined): boolean {
  if (!user || user.role !== "admin") return false;
  if (user.is_owner === 1) return true;
  const { email, tgId } = founderEnv();
  if (email && (user.email ?? "").toLowerCase() === email) return true;
  if (tgId && Number(user.telegram_id) === tgId) return true;
  return false;
}

type Subject = OwnerCandidate & { id: number };

/** Права пользователя: владелец — все; помощник — из таблицы; иначе []. */
export function getPermissions(db: Database.Database, user: Subject | null | undefined): Permission[] {
  if (!user || user.role !== "admin") return [];
  if (isOwner(user)) return [...PERMISSION_KEYS];
  const rows = db.prepare("SELECT permission FROM staff_permissions WHERE user_id = ?").all(user.id) as { permission: string }[];
  const granted = new Set(rows.map(r => r.permission));
  return PERMISSION_KEYS.filter(k => granted.has(k));
}

export function hasPermission(db: Database.Database, user: Subject | null | undefined, perm: Permission): boolean {
  if (!user || user.role !== "admin") return false;
  if (isOwner(user)) return true;
  return !!db.prepare("SELECT 1 FROM staff_permissions WHERE user_id = ? AND permission = ?").get(user.id, perm);
}

/**
 * Приводит флаг users.is_owner в соответствие с FOUNDER_EMAIL / TELEGRAM_CHAT_ID.
 * Если ни одна переменная не задана — флаги не трогаем (ручная установка в БД).
 * Возвращает true, если в БД есть хотя бы один владелец.
 */
export function syncOwnerFlag(db: Database.Database): boolean {
  const { email, tgId } = founderEnv();
  if (email || tgId) {
    db.prepare(`
      UPDATE users SET is_owner = CASE
        WHEN role = 'admin' AND ((? <> '' AND LOWER(email) = ?) OR (? <> 0 AND telegram_id = ?)) THEN 1
        ELSE 0 END
    `).run(email, email, tgId, tgId);
  }
  return !!db.prepare("SELECT 1 FROM users WHERE is_owner = 1 AND role = 'admin' LIMIT 1").get();
}
