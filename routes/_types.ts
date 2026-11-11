/**
 * Shared types and dependency bundle passed to every route factory.
 * Avoids circular imports: server.ts creates Deps, routes consume Deps.
 */
import type { Request, Response, NextFunction } from "express";
import type Database from "better-sqlite3";

// ─── DB Row types ─────────────────────────────────────────────────────────
export interface UserRow {
  id: number; email: string; password_hash: string;
  role: "user" | "seller" | "admin"; plan: "free" | "pro";
  plan_ends_at: string | null; ar_credits: number; created_at: string;
  telegram_id?: number | null;
  telegram_username?: string | null;
  auth_method?: "password" | "telegram" | "email" | "phone" | null;
  email_verified?: number;
  is_owner?: number | null;
}
export interface SafeUserRow {
  id: number; email: string; role: string; plan: string;
  plan_ends_at: string | null; ar_credits: number;
  is_owner?: number | null; telegram_id?: number | null;
}
export interface ProductRow {
  id: number; name: string; description: string; model_url: string;
  thumbnail_url: string | null; price: number; category: string;
  manufacturer_id: number | null; seller_id: number | null;
  width_mm: number; height_mm: number; depth_mm: number;
  is_active: number; created_at: string;
  manufacturer_name?: string; manufacturer_slug?: string;
}
export interface ManufacturerRow {
  id: number; name: string; slug: string; logo_url: string | null; is_active: number;
}
export interface ReferralRow {
  id: number; seller_id: number; model_id: number; slug: string;
  discount_percent: number; is_active: number; seller_email?: string;
}
export interface ReviewRow {
  id: number; rating: number; text: string | null;
  ar_used: number; created_at: string; user_email: string | null;
}
export interface JwtPayload { id: number; }

// ─── Augmented Express Request ────────────────────────────────────────────
export interface AuthRequest extends Request {
  user?: SafeUserRow;
  sessionId?: string;
  requestId?: string;
}

// ─── Middleware signatures ────────────────────────────────────────────────
export type Middleware = (req: AuthRequest, res: Response, next: NextFunction) => void;

// ─── Deps bundle passed to route factories ────────────────────────────────
// Generic Statement (loose params/result) — narrows from `any` so callers
// at least see .run / .get / .all on the prepared-statement union.
export type StmtBag = Record<string, Database.Statement<unknown[], unknown>>;

export interface RouteDeps {
  db: InstanceType<typeof Database>;
  stmts: StmtBag;
  authenticate: Middleware;
  optionalAuth: Middleware;
  requireAdmin: Middleware;
  requirePermission: (perm: import("../src/lib/permissions.js").Permission) => Middleware;
  requireOwner: Middleware;
  parseId: (val: unknown) => number | null;
  rotateSession: (req: AuthRequest, res: Response, userId: number) => string;
  createAuthToken: (userId: number) => string;
  dbCount: (sql: string, ...params: unknown[]) => number;
  countArViews: (user: SafeUserRow | null, sessionId: string) => number;
  FREE_AR_LIMIT: number;
  MESHY_API_KEY: string | undefined;
  GEMINI_API_KEY: string | undefined;
  OPENAI_API_KEY: string | undefined;
  ANTHROPIC_API_KEY: string | undefined;
  BEPAID_SHOP_ID: string | undefined;
  BEPAID_SHOP_KEY: string | undefined;
  R2_ACCOUNT_ID: string | undefined;
  R2_ACCESS_KEY_ID: string | undefined;
  R2_SECRET_ACCESS_KEY: string | undefined;
  R2_BUCKET: string | undefined;
  R2_PUBLIC_URL: string | undefined;
  JWT_SECRET: string;
}
