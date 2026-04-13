/**
 * Audit log helper.
 * Writes sensitive security events to the audit_log SQLite table.
 *
 * Actions tracked:
 *   register, login, login_fail, logout, account_delete
 *   role_change, plan_upgrade, plan_downgrade
 *   product_create, product_update, product_delete
 *   import_csv, import_url
 *   referral_create, referral_delete
 *
 * Usage:
 *   import { audit } from "../lib/audit.js";
 *   audit(db, { userId: 42, action: "login", ip: req.ip, requestId: req.requestId });
 */
import type Database from "better-sqlite3";

export interface AuditEntry {
  userId?: number | null;
  action: string;
  target?: string;
  ip?: string;
  requestId?: string;
}

// Prepared statement cache keyed by DB instance
const stmtCache = new WeakMap<Database.Database, Database.Statement>();

export function audit(db: Database.Database, entry: AuditEntry): void {
  try {
    let stmt = stmtCache.get(db);
    if (!stmt) {
      stmt = db.prepare(
        "INSERT INTO audit_log (user_id, action, target, ip, request_id) VALUES (?, ?, ?, ?, ?)"
      );
      stmtCache.set(db, stmt);
    }
    stmt.run(
      entry.userId ?? null,
      entry.action,
      entry.target ?? null,
      entry.ip ?? null,
      entry.requestId ?? null,
    );
  } catch (e) {
    // Audit must never crash the application
    console.error("[audit] write failed:", (e as Error).message);
  }
}

/** Extract client IP from request, respecting X-Forwarded-For (behind Cloudflare/Nginx) */
export function clientIp(req: { headers: Record<string, string | string[] | undefined>; socket?: { remoteAddress?: string } }): string {
  const xff = req.headers["x-forwarded-for"];
  if (xff) {
    const ips = Array.isArray(xff) ? xff[0] : xff;
    return ips.split(",")[0].trim().slice(0, 45); // max IPv6 length
  }
  return (req.socket?.remoteAddress ?? "").slice(0, 45);
}
