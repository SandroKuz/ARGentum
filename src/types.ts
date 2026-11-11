import type { CategorySlug } from "./lib/categories";
export interface Product {
  id: number;
  name: string;
  description: string;
  model_url: string;
  thumbnail_url: string | null;
  price: number;
  category: CategorySlug;
  manufacturer_id: number;
  manufacturer_name?: string;
  manufacturer_slug?: string;
  seller_id: number;
  width_mm: number;
  height_mm: number;
  depth_mm: number;
}

export interface Manufacturer {
  id: number;
  name: string;
  slug: string;
  logo_url: string | null;
}

export interface User {
  id: number;
  email: string;
  role: "user" | "seller" | "admin";
  plan: "free" | "pro";
  plan_ends_at: string | null;
  ar_credits: number;
  display_name?: string | null;
  telegram_username?: string | null;
  /** Только из /api/auth/me: владелец и список прав (для скрытия вкладок админки). */
  is_owner?: boolean;
  permissions?: string[];
}

/** Человекочитаемое имя пользователя для UI.
 *  Приоритет: display_name (имя из Telegram) → @username → префикс реального
 *  email → «Профиль». Никогда не показываем «tg-390502900». */
export function userDisplayName(user: Pick<User, "email" | "display_name" | "telegram_username"> | null | undefined): string {
  if (!user) return "Профиль";
  if (user.display_name) return user.display_name;
  if (user.telegram_username) return user.telegram_username;
  // Синтетический tg-email прячем — он не информативен.
  if (user.email && !user.email.endsWith("@telegram.local")) return user.email.split("@")[0];
  return "Профиль";
}

export interface Quota {
  plan: "free" | "pro";
  used: number;
  limit: number | null;
  remaining: number | null;
  ar_credits?: number;
  plan_ends_at?: string | null;
}

export interface Discount {
  percent: number;
}

export type DoorCategory = "entrance" | "interior";
