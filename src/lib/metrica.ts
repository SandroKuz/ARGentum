/**
 * Yandex Metrica wrapper — typed helpers for tracking key business events.
 *
 * How to use:
 *   1. Add VITE_METRICA_ID=XXXXXXXX to your .env
 *   2. The script is injected into index.html at build time via vite-plugin-html
 *      or manually (see public/ym-init.js).
 *   3. Call metrica.* anywhere in the app.
 *
 * All calls are no-ops when ym is not loaded (dev or script blocked).
 */

declare global {
  interface Window {
    ym?: (id: number, method: string, ...args: unknown[]) => void;
    dataLayer?: unknown[];
  }
}

const ID = Number(import.meta.env.VITE_METRICA_ID ?? 0);

function ym(method: string, ...args: unknown[]) {
  if (!ID || typeof window.ym !== "function") return;
  window.ym(ID, method, ...args);
}

export const metrica = {
  /** Page view (called automatically by Metrica, but useful for SPA route changes) */
  hit(url: string) {
    ym("hit", url);
  },

  /** User registered */
  register() {
    ym("reachGoal", "registration");
  },

  /** User started AR session */
  arStart(productId: number, category: string) {
    ym("reachGoal", "ar_start", { product_id: productId, category });
  },

  /** User successfully placed object in AR */
  arPlaced(productId: number) {
    ym("reachGoal", "ar_placed", { product_id: productId });
  },

  /** Catalog page viewed */
  catalogView() {
    ym("reachGoal", "catalog_view");
  },

  /** Product page viewed (model page) */
  productView(productId: number, category: string) {
    ym("reachGoal", "product_view", { product_id: productId, category });
  },

  /** User took a screenshot */
  arScreenshot(productId: number) {
    ym("reachGoal", "ar_screenshot", { product_id: productId });
    window.dataLayer?.push({ event: "ar_screenshot", product_id: productId });
  },

  /** User hit the paywall */
  paywallShown() {
    ym("reachGoal", "paywall_shown");
  },

  /** User clicked "Pay" — initiated BePaid checkout */
  paymentInitiated() {
    ym("reachGoal", "payment_initiated");
  },

  /** Inquiry form submitted */
  inquirySent(productId: number) {
    ym("reachGoal", "inquiry_sent", { product_id: productId });
    window.dataLayer?.push({ event: "inquiry_sent", product_id: productId });
  },

  /** User added product to wishlist */
  wishlistAdd(productId: number) {
    ym("reachGoal", "wishlist_add", { product_id: productId });
  },

  /** User shared product */
  share(channel: string) {
    ym("reachGoal", "share", { channel });
    window.dataLayer?.push({ event: "ar_share", channel });
  },

  /** User subscribed to push notifications */
  pushSubscribed() {
    ym("reachGoal", "push_subscribed");
  },

  /** AI Designer used */
  aiDesigner() {
    ym("reachGoal", "ai_designer");
  },

  /** Try-own-object (viral upload) used */
  tryOwn() {
    ym("reachGoal", "try_own");
  },
};
