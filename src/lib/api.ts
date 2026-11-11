import type { Product, Manufacturer, User, Quota, Discount } from "../types";

import { funnelSource } from "./funnel";

const TOKEN_KEY = "argentum_token";

function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

async function request<T>(url: string, opts?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    ...(opts?.headers as Record<string, string>),
  };
  // Don't set Content-Type for FormData — browser sets it with boundary automatically
  if (!(opts?.body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
  }
  const token = getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(url, { ...opts, headers });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw Object.assign(new Error(body.error || res.statusText), { status: res.status, body });
  }
  return res.json();
}

/** Re-export for components that need authenticated JSON fetch without a full API wrapper */
export const apiFetch = request;

/** Type guard for our API error shape thrown by request() */
export interface ApiError extends Error { status: number; body: Record<string, unknown>; }
export function isApiError(e: unknown): e is ApiError {
  return e instanceof Error && "status" in e && typeof (e as ApiError).status === "number";
}

// ─── Auth ──────────────────────────────────────────────────────
export async function login(email: string, password: string) {
  const data = await request<{ token: string; user: User }>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  setToken(data.token);
  return data.user;
}

export async function register(email: string, password: string, role: string = "user", inviteCode?: string, ref?: string) {
  const data = await request<{ token: string; user: User }>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({
      email, password, role, consent: true,
      ...(inviteCode ? { invite_code: inviteCode } : {}),
      ...(ref ? { ref } : {}),
    }),
  });
  setToken(data.token);
  return data.user;
}

export async function getMyRefLink(): Promise<{ code: string; share_url: string }> {
  return request("/api/auth/my-ref-link");
}

// ── Passwordless: email magic-code ────────────────────────────────────────
export async function startEmailMagic(email: string, ref?: string): Promise<void> {
  await request("/api/auth/passwordless/email/start", {
    method: "POST",
    body: JSON.stringify({ email, consent: true, ...(ref ? { ref } : {}) }),
  });
}

export async function verifyEmailMagic(email: string, code: string): Promise<User> {
  const data = await request<{ token: string; user: User }>("/api/auth/passwordless/email/verify", {
    method: "POST",
    body: JSON.stringify({ email, code }),
  });
  setToken(data.token);
  return data.user;
}

// ── Passwordless: SMS-OTP ─────────────────────────────────────────────────
export async function startPhoneSms(phone: string, ref?: string): Promise<void> {
  await request("/api/auth/passwordless/phone/start", {
    method: "POST",
    body: JSON.stringify({ phone, consent: true, ...(ref ? { ref } : {}) }),
  });
}

export async function verifyPhoneSms(phone: string, code: string): Promise<User> {
  const data = await request<{ token: string; user: User }>("/api/auth/passwordless/phone/verify", {
    method: "POST",
    body: JSON.stringify({ phone, code }),
  });
  setToken(data.token);
  return data.user;
}

// ── Telegram Login Widget callback ────────────────────────────────────────
// Payload comes from the official widget on the auth page (window.onTelegramAuth).
export interface TelegramAuthPayload {
  id:         number;
  first_name?: string;
  last_name?:  string;
  username?:   string;
  photo_url?:  string;
  auth_date:   number;
  hash:        string;
}
export async function loginWithTelegram(payload: TelegramAuthPayload, ref?: string): Promise<User> {
  const data = await request<{ token: string; user: User }>("/api/auth/telegram", {
    method: "POST",
    body: JSON.stringify({ ...payload, ...(ref ? { ref } : {}) }),
  });
  setToken(data.token);
  return data.user;
}

export async function getMe(): Promise<User | null> {
  if (!getToken()) return null;
  try {
    const data = await request<{ user: User }>("/api/auth/me");
    return data.user;
  } catch {
    clearToken();
    return null;
  }
}

// ─── Manufacturers ─────────────────────────────────────────────
export async function getManufacturers(category?: string): Promise<Manufacturer[]> {
  const url = category ? `/api/manufacturers?category=${category}` : "/api/manufacturers";
  return request(url);
}

// ─── Products ──────────────────────────────────────────────────
export async function getProducts(category?: string, manufacturer?: string, seller?: string): Promise<Product[]> {
  const params = new URLSearchParams();
  if (category) params.set("category", category);
  if (manufacturer) params.set("manufacturer", manufacturer);
  if (seller) params.set("seller", seller);
  const qs = params.toString();
  return request(`/api/products${qs ? `?${qs}` : ""}`);
}

export async function getProduct(id: number | string, ref?: string): Promise<{ product: Product; discount: Discount | null }> {
  const url = ref ? `/api/products/${id}?ref=${ref}` : `/api/products/${id}`;
  return request(url);
}

export async function getSimilarProducts(id: number | string): Promise<Product[]> {
  return request(`/api/products/${id}/similar`);
}

export async function getTrendingProducts(limit = 8): Promise<Product[]> {
  return request(`/api/products/trending?limit=${limit}`);
}

// ─── Quota ─────────────────────────────────────────────────────
export async function getQuota(): Promise<Quota> {
  return request("/api/quota");
}

export async function trackArView(model_id: number): Promise<{ allowed: boolean; used?: number; remaining?: number; error?: string }> {
  try {
    return await request("/api/ar-view", {
      method: "POST",
      body: JSON.stringify({ model_id, src: funnelSource() }),
    });
  } catch (e: unknown) {
    if (isApiError(e) && e.status === 402) return { allowed: false, ...(e.body as object) };
    throw e;
  }
}

// ─── Account management ────────────────────────────────────────
export async function deleteAccount(): Promise<void> {
  await request("/api/auth/account", { method: "DELETE" });
  clearToken();
}

// ─── Seller: stats + products ──────────────────────────────────
export interface SellerStats {
  total_products: number;
  products_with_model: number;
  ar_views_total: number;
  ar_views_week: number;
  ar_views_week_change: number;
  inquiries_total?: number;
  converted_total?: number;
}

export async function getSellerStats(): Promise<SellerStats> {
  return request("/api/seller/stats");
}

/** Загрузка готового GLB продавцом (альтернатива AI-генерации).
 *  Опциональное фото товара (thumbnail) сохраняется как обложка карточки. */
export async function uploadOwnGlb(
  file: File,
  name: string,
  category: string,
  extra?: { manufacturer?: string; width_mm?: number; height_mm?: number; depth_mm?: number; thumbnail?: File },
): Promise<{ id: number; model_url: string }> {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("name", name);
  fd.append("category", category);
  if (extra?.manufacturer) fd.append("manufacturer", extra.manufacturer);
  if (extra?.width_mm)  fd.append("width_mm",  String(extra.width_mm));
  if (extra?.height_mm) fd.append("height_mm", String(extra.height_mm));
  if (extra?.depth_mm)  fd.append("depth_mm",  String(extra.depth_mm));
  if (extra?.thumbnail) fd.append("thumbnail", extra.thumbnail);
  return request("/api/seller/upload-glb", { method: "POST", body: fd });
}

/** Админ загружает GLB ОТ ИМЕНИ продавца. */
export async function adminUploadGlbFor(sellerId: number, file: File, name: string, category: string): Promise<{ id: number; model_url: string; seller_email: string }> {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("name", name);
  fd.append("category", category);
  return request(`/api/admin/upload-glb-for/${sellerId}`, { method: "POST", body: fd });
}

export interface SellerInquiry {
  id: number;
  buyer_name: string;
  buyer_contact: string;
  message?: string | null;
  converted: number;
  created_at: string;
  product_name: string | null;
  product_id: number | null;
}
/** «Фасад → 3D»: фото + Ш×В×Г → GLB-превью (Blob). Ничего не сохраняет. */
export async function facade3d(photo: File, dims: { width_mm: number; height_mm: number; depth_mm: number }): Promise<{ blob: Blob; aspect: number }> {
  const fd = new FormData();
  fd.append("photo", photo);
  fd.append("width_mm", String(dims.width_mm));
  fd.append("height_mm", String(dims.height_mm));
  fd.append("depth_mm", String(dims.depth_mm));
  const headers: Record<string, string> = {};
  const token = getToken();
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const res = await fetch("/api/seller/facade-3d", { method: "POST", body: fd, headers });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw Object.assign(new Error(body.error || res.statusText), { status: res.status, body });
  }
  return { blob: await res.blob(), aspect: Number(res.headers.get("X-Facade-Aspect")) || 0 };
}
export async function getSellerCapabilities(): Promise<{ photo_to_3d: boolean }> {
  return request("/api/seller/capabilities");
}
export async function getSellerInquiries(): Promise<SellerInquiry[]> {
  return request("/api/seller/inquiries");
}
export async function convertInquiry(id: number, converted: boolean): Promise<{ ok: boolean; converted: boolean }> {
  return request(`/api/seller/inquiries/${id}/convert`, {
    method: "POST",
    body: JSON.stringify({ converted }),
  });
}

export interface SellerTrendingProduct {
  id: number; name: string; thumbnail_url: string | null;
  views_this_week: number; views_prev_week: number; growth: number;
}

export async function getSellerTrending(): Promise<SellerTrendingProduct[]> {
  return request("/api/seller/trending");
}

export interface SellerForecast {
  id: number; name: string; thumbnail_url: string | null;
  forecast_views_next_week: number; views_this_week: number;
}

export async function getSellerForecast(): Promise<SellerForecast[]> {
  return request("/api/seller/forecast");
}

// ─── Seller: 3D generation ─────────────────────────────────────
export async function generate3d(image_url: string): Promise<{ task_id: string }> {
  return request("/api/seller/generate-3d", {
    method: "POST",
    body: JSON.stringify({ image_url }),
  });
}

export async function poll3d(task_id: string): Promise<{ status: string; model_url: string | null }> {
  return request(`/api/seller/generate-3d/${encodeURIComponent(task_id)}`);
}

// ─── Public: try your own object (no auth required) ─────────────
export async function tryObject(image_data: string): Promise<{ task_id: string }> {
  return request("/api/ar/try-object", {
    method: "POST",
    body: JSON.stringify({ image_data }),
  });
}

export async function pollTryObject(task_id: string): Promise<{ status: string; model_url: string | null }> {
  return request(`/api/ar/try-object/${encodeURIComponent(task_id)}`);
}

export async function createSellerProduct(data: {
  name: string; price: number; category: string;
  model_url: string; thumbnail_url?: string;
  width_mm?: number; height_mm?: number; depth_mm?: number;
  manufacturer?: string;
}): Promise<{ id: number }> {
  return request("/api/seller/products", { method: "POST", body: JSON.stringify(data) });
}

// ─── Seller: analytics ─────────────────────────────────────────
export interface AnalyticsData {
  days: number;
  total: number;
  trend: number;
  daily: { day: string; views: number }[];
  by_product: { id: number; name: string; thumbnail_url: string | null; views: number }[];
  funnel?: { all: FunnelTotals; qr: FunnelTotals };
  funnel_by_product?: { id: number; name: string; thumbnail_url: string | null; all: FunnelTotals; qr: FunnelTotals }[];
}
export interface FunnelTotals { view: number; ar_start: number; placed: number; inquiry: number }

export async function getSellerAnalytics(period: "7d" | "30d" | "90d"): Promise<AnalyticsData> {
  return request(`/api/seller/analytics?period=${period}`);
}

// ─── Seller: product management ────────────────────────────────
export interface SellerProduct {
  id: number; name: string; price: number; category: string;
  thumbnail_url: string | null; model_url: string | null;
  is_active: number; created_at: string; ar_views: number;
  width_mm?: number; height_mm?: number; depth_mm?: number;
  seller_email?: string | null;
}

export async function getMyProducts(): Promise<SellerProduct[]> {
  return request("/api/seller/my-products");
}

export async function updateMyProduct(id: number, data: Partial<{
  name: string; price: number; is_active: boolean;
  width_mm: number; height_mm: number; depth_mm: number;
  category: string; thumbnail_url: string;
}>): Promise<void> {
  await request(`/api/seller/my-products/${id}`, { method: "PATCH", body: JSON.stringify(data) });
}

/** Заменить фото товара. Возвращает новый thumbnail_url. */
export async function uploadProductThumbnail(id: number, file: File): Promise<{ thumbnail_url: string }> {
  const fd = new FormData();
  fd.append("file", file);
  return request(`/api/seller/my-products/${id}/thumbnail`, { method: "POST", body: fd });
}

/** Продавец просит продление — founder получает кнопку в Telegram. */
export async function requestExtension(): Promise<void> {
  await request("/api/seller/billing/extend-request", { method: "POST" });
}

/** Сменить (или установить) пароль. current не нужен для passwordless. */
export async function changePassword(newPassword: string, currentPassword?: string): Promise<void> {
  await request("/api/auth/change-password", {
    method: "POST",
    body: JSON.stringify({ new_password: newPassword, current_password: currentPassword }),
  });
}

// ── Admin Cockpit ──────────────────────────────────────────────────────
export interface AdminUser {
  id: number; email: string; role: string; plan: string;
  telegram_id: number | null; telegram_username: string | null;
  created_at: string; products_count: number; inquiries_count: number;
  plan_ends_at?: string | null;
  last_login?: string | null;
  last_payment_at?: string | null;
  paid_total_kopecks?: number;
}
export interface AdminAuditRow {
  id: number; created_at: string; action: string; target: string | null;
  ip: string | null; user_id: number | null;
  user_email: string | null; user_role: string | null;
}
export interface AdminInvite {
  id: number; code: string; trial_days: number; max_uses: number;
  used_count: number; note: string | null; expires_at: string | null;
  created_at: string; created_by_email: string | null;
}

export const adminApi = {
  users:        (): Promise<AdminUser[]> => request("/api/admin/users"),
  patchUser:    (id: number, data: { role?: string; plan?: string; plan_ends_at?: string | null }) =>
    request(`/api/admin/users/${id}`, { method: "PATCH", body: JSON.stringify(data) }) as Promise<{ ok: boolean }>,
  mergeUsers:   (keepId: number, mergeId: number) =>
    request("/api/admin/users/merge", { method: "POST", body: JSON.stringify({ keepId, mergeId }) }) as Promise<{ ok: boolean }>,
  audit:        (filters: { action?: string; user_id?: number; since?: string; q?: string; limit?: number } = {}): Promise<AdminAuditRow[]> => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(filters)) if (v !== undefined && v !== "") qs.set(k, String(v));
    return request(`/api/admin/audit?${qs}`);
  },
  auditActions: (): Promise<Array<{ action: string; count: number }>> => request("/api/admin/audit/actions"),
  invites:      (): Promise<AdminInvite[]> => request("/api/admin/invites"),
  createInvite: (data: { trial_days?: number; max_uses?: number; note?: string; expires_days?: number } = {}) =>
    request("/api/admin/invites", { method: "POST", body: JSON.stringify(data) }) as Promise<{ ok: boolean; code: string; url: string }>,
  deleteInvite: (id: number) =>
    request(`/api/admin/invites/${id}`, { method: "DELETE" }) as Promise<{ ok: boolean }>,
};

export interface StaffMember { id: number; email: string; prev_role: string | null; permissions: string[]; }
export const staffApi = {
  list:   (): Promise<{ staff: StaffMember[] }> => request("/api/admin/staff"),
  appoint: (email: string, permissions: string[]) =>
    request("/api/admin/staff", { method: "POST", body: JSON.stringify({ email, permissions }) }) as Promise<{ ok: boolean }>,
  update: (id: number, permissions: string[]) =>
    request(`/api/admin/staff/${id}`, { method: "PATCH", body: JSON.stringify({ permissions }) }) as Promise<{ ok: boolean }>,
  revoke: (id: number) =>
    request(`/api/admin/staff/${id}`, { method: "DELETE" }) as Promise<{ ok: boolean }>,
};

export async function deleteMyProduct(id: number): Promise<void> {
  await request(`/api/seller/my-products/${id}`, { method: "DELETE" });
}

// ─── Payments ──────────────────────────────────────────────────
export async function createPayment() {
  return request("/api/payments/create", { method: "POST" });
}

export interface CreditPack {
  id: string; views: number; label: string; price_byn: number;
}

export async function getCreditPacks(): Promise<CreditPack[]> {
  return request("/api/payments/packs");
}

export async function buyCredits(pack_id: string, email?: string): Promise<{ checkout_url: string; demo?: boolean; message?: string }> {
  return request("/api/payments/buy-credits", {
    method: "POST",
    body: JSON.stringify({ pack_id, email }),
  });
}

// ─── Referrals ─────────────────────────────────────────────────
export interface ReferralLink {
  id: number; slug: string; discount_percent: number; is_active: number;
  created_at: string; product_id: number; product_name: string;
  thumbnail_url: string | null; clicks: number;
}
export async function getReferralLinks(): Promise<ReferralLink[]> {
  return request("/api/referrals");
}
export async function createReferralLink(product_id: number, discount_percent: number): Promise<{ id: number; slug: string; share_url: string }> {
  return request("/api/referrals", { method: "POST", body: JSON.stringify({ product_id, discount_percent }) });
}
export async function deleteReferralLink(id: number): Promise<void> {
  await request(`/api/referrals/${id}`, { method: "DELETE" });
}

// ─── Search ────────────────────────────────────────────────────
export interface SearchResult {
  id: number; name: string; price: number; category: string;
  thumbnail_url: string | null; model_url: string | null;
  is_active: number; manufacturer_name: string | null;
}

// ─── Product colours (RAL + seller custom) ────────────────────
export interface ProductColorRow {
  id: number;
  hex: string;
  name: string;
  ral_code: string | null;
  sort_order: number;
}

export async function getProductColors(productId: number): Promise<ProductColorRow[]> {
  return request(`/api/products/${productId}/colors`);
}

// Nano Banana — фотореалистичная перекраска товара (Gemini image gen).
export interface RecolorResult { image_url: string; cached: boolean }
export async function recolorProduct(productId: number, color: string, material?: string): Promise<RecolorResult> {
  return request(`/api/ai/recolor`, {
    method: "POST",
    body: JSON.stringify({ product_id: productId, color, material }),
  });
}

export async function addProductColor(productId: number, body: { hex: string; name: string; ral_code?: string }): Promise<ProductColorRow> {
  return request(`/api/seller/products/${productId}/colors`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function deleteProductColor(productId: number, colorId: number): Promise<void> {
  await request(`/api/seller/products/${productId}/colors/${colorId}`, { method: "DELETE" });
}

// ─── Leads (lead-magnet email captures) ───────────────────────
export async function captureLead(email: string, source: string): Promise<void> {
  await request("/api/leads", {
    method: "POST",
    body: JSON.stringify({ email, source, consent: true }),
  });
}

export interface BusinessLeadInput {
  email: string;
  phone: string;
  company_name: string;
  unp: string;     // 9 цифр — формат МНС РБ
}

/** Заявка от магазина. Сервер вернёт duplicate:true если УНП уже подавался. */
export async function captureBusinessLead(input: BusinessLeadInput): Promise<{ duplicate: boolean }> {
  return request<{ ok: true; duplicate: boolean }>("/api/leads", {
    method: "POST",
    body: JSON.stringify({ ...input, source: "b2b-seller", consent: true }),
  }).then(r => ({ duplicate: r.duplicate }));
}

export async function searchProducts(q: string, limit = 20): Promise<SearchResult[]> {
  if (!q || q.length < 2) return [];
  const params = new URLSearchParams({ q, limit: String(limit) });
  return request(`/api/products/search?${params}`);
}

// ─── Кабинет покупателя (/me) ──────────────────────────────────
export interface MeCabinet {
  recent_ar: { id: number; name: string; category: string; thumbnail_url: string | null; last_at: string; times: number }[];
  rooms: { id: string; name: string; updated_at: string; count: number; covers: string[] }[];
  rooms_total: number;
}
export async function getMeCabinet(): Promise<MeCabinet> {
  return request("/api/me/cabinet");
}

// ─── Админ: аналитика платформы ────────────────────────────────
export interface AdminAnalytics {
  period: "7d" | "30d" | "90d"; days: number;
  totals: FunnelTotals;
  by_source: Record<"web" | "qr" | "embed", FunnelTotals>;
  daily: { day: string; view: number; ar_start: number; inquiry: number }[];
  top: {
    products_ar: { id: number; name: string; seller_name: string; n: number }[];
    products_inquiries: { id: number; name: string; seller_name: string; n: number }[];
    sellers_ar: { id: number; name: string; products: number; n: number }[];
    sellers_inquiries: { id: number; name: string; products: number; n: number }[];
  };
  inquiries: { total: number; converted: number };
  active_sellers: number; active_products: number;
}
export async function getAdminAnalytics(period: "7d" | "30d" | "90d"): Promise<AdminAnalytics> {
  return request(`/api/admin/analytics?period=${period}`);
}

// ─── Wishlist ──────────────────────────────────────────────────
export async function getWishlist(): Promise<{ items: Array<{ id: number; name: string; price: number; category: string; thumbnail_url: string | null; model_url: string | null; width_mm: number; height_mm: number }> }> {
  return request("/api/wishlist");
}

export async function addToWishlist(product_id: number): Promise<void> {
  await request("/api/wishlist", { method: "POST", body: JSON.stringify({ product_id }) });
}

export async function removeFromWishlist(product_id: number): Promise<void> {
  await request(`/api/wishlist/${product_id}`, { method: "DELETE" });
}

// ─── Push Notifications ────────────────────────────────────────
export async function getPushVapidKey(): Promise<string> {
  const data = await request<{ vapid_public_key: string }>("/api/push/vapid-public-key");
  return data.vapid_public_key;
}

export async function subscribePush(subscription: PushSubscriptionJSON): Promise<void> {
  await request("/api/push/subscribe", { method: "POST", body: JSON.stringify({ subscription }) });
}

export async function unsubscribePush(endpoint: string): Promise<void> {
  await request("/api/push/subscribe", { method: "DELETE", body: JSON.stringify({ endpoint }) });
}

// ─── Admin: overview dashboard ─────────────────────────────────
export interface AdminOverview {
  total_users:       number;
  sellers:           number;
  total_products:    number;
  active_products:   number;
  inquiries_total:   number;
  ar_views_total:    number;
  ar_views_7d:       number;
  inquiries_7d:      number;
  revenue_byn_7d:    number;
  paid_orders_total: number;
}

export interface AdminTimelineRow {
  day:          string;
  new_users:    number;
  new_products: number;
  ar_views:     number;
  inquiries:    number;
}

export interface AdminTopSeller {
  id:             number;
  email:          string;
  display_name:   string;
  products:       number;
  views_7d:       number;
  inquiries_7d:   number;
  converted_7d:   number;
  conversion_pct: number;
}

export interface AdminRecentUser {
  id:           number;
  email:        string;
  display_name: string;
  role:         string;
  created_at:   string;
}

export interface AdminRecentInquiry {
  id:            number;
  buyer_name:    string | null;
  buyer_contact: string | null;
  created_at:    string;
  product_name:  string | null;
  seller_email:  string | null;
}

export interface AdminRecentPayment {
  id:         string;
  kind:       string;
  amount:     number;
  currency:   string;
  paid_at:    string;
  user_email: string;
}

export interface AdminRecent {
  users:     AdminRecentUser[];
  inquiries: AdminRecentInquiry[];
  payments:  AdminRecentPayment[];
}

export async function getAdminOverview(): Promise<AdminOverview> {
  return request("/api/admin/stats/overview");
}

export async function getAdminTimeline(days = 30): Promise<AdminTimelineRow[]> {
  return request(`/api/admin/stats/timeline?days=${days}`);
}

export async function getAdminTopSellers(limit = 10): Promise<AdminTopSeller[]> {
  return request(`/api/admin/stats/top-sellers?limit=${limit}`);
}

export async function getAdminRecent(limit = 20): Promise<AdminRecent> {
  return request(`/api/admin/stats/recent?limit=${limit}`);
}

// ── Saved rooms (server sync) ─────────────────────────────────────────────
import type { SavedRoom } from "./rooms";

export async function pullServerRooms(): Promise<SavedRoom[]> {
  const data = await request<{ rooms: SavedRoom[] }>("/api/rooms");
  return data.rooms;
}

/** Bulk-merge local → server, returns the server's merged state. */
export async function syncRoomsToServer(local: SavedRoom[]): Promise<SavedRoom[]> {
  const data = await request<{ rooms: SavedRoom[] }>("/api/rooms/sync", {
    method: "POST",
    body: JSON.stringify({ rooms: local }),
  });
  return data.rooms;
}

// ── «Share my room» — публичная snapshot-ссылка комнаты ─────────────
export interface RoomShare { slug: string; url: string }
export async function shareRoom(name: string, productIds: number[]): Promise<RoomShare> {
  return request("/api/rooms/share", { method: "POST", body: JSON.stringify({ name, productIds }) });
}
export interface RoomSharePublic { slug: string; name: string; productIds: number[]; views: number }
export async function getSharedRoom(slug: string): Promise<RoomSharePublic> {
  return request(`/api/rooms/share/${slug}`);
}
