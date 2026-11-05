/**
 * Воронка AR (клиент). Источник визита запоминается на вкладку при входе:
 * `?src=qr` — табличка в шоуруме, `utm_source=embed` — кнопка на сайте продавца.
 * Шаги уходят обезличенно (см. lib/funnel.ts на сервере). Ошибки глушим:
 * аналитика не должна мешать покупателю.
 */
import { apiFetch } from "./api";

type Source = "web" | "qr" | "embed";
const KEY = "ard_src";

export function captureSource(): void {
  try {
    const q = new URLSearchParams(window.location.search);
    const src: Source | null = q.get("src") === "qr" ? "qr" : q.get("utm_source") === "embed" ? "embed" : null;
    if (src) sessionStorage.setItem(KEY, src);
  } catch { /* private mode / storage blocked */ }
}

export function funnelSource(): Source {
  try {
    const v = sessionStorage.getItem(KEY);
    return v === "qr" || v === "embed" ? v : "web";
  } catch { return "web"; }
}

export function trackFunnelStep(productId: number, step: "view" | "placed"): void {
  apiFetch("/api/funnel", {
    method: "POST",
    body: JSON.stringify({ product_id: productId, step, src: funnelSource() }),
  }).catch(() => { /* 204 без тела и сетевые ошибки — молча */ });
}
