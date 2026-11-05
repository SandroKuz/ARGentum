/**
 * Yandex Metrica wrapper — typed helpers for tracking key business events.
 *
 * Loaded LAZILY only after the user grants analytics consent
 * (Закон РБ № 99-З «О защите персональных данных», ст. 5). Until then
 * `init()` is a no-op and every metrica.* call is a harmless no-op.
 *
 * Lifecycle:
 *   1. CookieBanner saves consent → calls `metrica.init()` once.
 *   2. init() plants the `window.ym` queue stub, injects tag.js and queues
 *      `init`; tag.js flushes the queue once it loads.
 *
 * Раньше stub жил inline-скриптом в index.html, но CSP (script-src без
 * 'unsafe-inline') его блокировал → `window.ym?.(ID,"init")` молча не
 * выполнялся и Метрика не работала вовсе. Теперь stub ставится здесь, и
 * только ПОСЛЕ согласия — до него не копится ни одного события (99-З).
 */

declare global {
  interface Window {
    ym?: ((id: number, method: string, ...args: unknown[]) => void) & { a?: unknown[]; l?: number };
    dataLayer?: unknown[];
  }
}

const ID = Number(import.meta.env.VITE_METRICA_ID ?? 0);
const TAG_SRC = "https://mc.yandex.ru/metrika/tag.js";
let initialized = false;

/** Idempotent: load the Metrica tag once, after consent. Safe to call at any time. */
export function initMetrica(): void {
  if (initialized || !ID || typeof window === "undefined") return;
  initialized = true;
  if (Array.from(document.scripts).some(s => s.src === TAG_SRC)) {
    // Tag already present (e.g. HMR), just init.
    window.ym?.(ID, "init", { clickmap: true, trackLinks: true, accurateTrackBounce: true, ecommerce: "dataLayer" });
    return;
  }
  // Стандартный stub Яндекса: копит вызовы до загрузки tag.js.
  if (typeof window.ym !== "function") {
    const stub = ((...args: unknown[]) => { (stub.a = stub.a || []).push(args); }) as NonNullable<Window["ym"]>;
    stub.l = Date.now();
    window.ym = stub;
  }
  const script = document.createElement("script");
  script.async = true;
  script.src = TAG_SRC;
  document.head.appendChild(script);
  window.ym?.(ID, "init", { clickmap: true, trackLinks: true, accurateTrackBounce: true, ecommerce: "dataLayer" });
}

function ym(method: string, ...args: unknown[]) {
  if (!ID || typeof window.ym !== "function") return;
  // If user hasn't consented yet, calls land in the bootstrap queue (window.ym.a)
  // and are flushed by the tag once it loads — or harmlessly discarded otherwise.
  window.ym(ID, method, ...args);
}

export const metrica = {
  /** Inject Yandex Metrica tag — call ONLY after analytics consent. */
  init: initMetrica,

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

  /** User opened the universal fullscreen 3D viewer (AR-independent path) */
  model3dView(productId: number) {
    ym("reachGoal", "model_3d_view", { product_id: productId });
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
  /** Покупатель вернулся из нативной AR и увидел шит «Узнать цену». */
  arReturnShown(productId: number) {
    ym("reachGoal", "ar_return_shown", { product_id: productId });
  },
  /** Нажал «Узнать цену» в шите после AR — ключевой шаг воронки AR → заявка. */
  arReturnInquiry(productId: number) {
    ym("reachGoal", "ar_return_inquiry", { product_id: productId });
  },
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
