/**
 * pricing.ts — ЕДИНЫЙ источник истины по тарифам.
 *
 * Импортируется И фронтендом (PaywallModal, billing) И бэкендом
 * (routes/payments.ts), чтобы цена на кнопке и цена в чекауте не разъехались.
 *
 * ┌──────────────────────────────────────────────────────────────────────┐
 * │ ВНИМАНИЕ: ДЕМО-ЦЕНЫ. Подтвердить с founder ПЕРЕД подключением BePaid.        │
 * │     Меняешь число здесь — меняется и витрина, и сумма заказа.          │
 * │     Модель (со слов founder): 3 примерки бесплатно → пакет 15 за 20 →  │
 * │     PRO безлимит. Цена PRO — плейсхолдер, уточнить.                    │
 * └──────────────────────────────────────────────────────────────────────┘
 *
 * Все цены — в БЕЛОРУССКИХ РУБЛЯХ (BYN), целым числом рублей для читаемости.
 * Бэкенд переводит в копейки (× 100) для BePaid.
 */

/** Сколько бесплатных AR-примерок до paywall (демо-режим, без регистрации). */
export const FREE_VIEWS = 3;

export interface CreditPack {
  /** Стабильный id — передаётся на /api/payments/buy-credits. */
  id: string;
  /** Сколько AR-примерок начисляет пакет. */
  views: number;
  /** Цена в BYN (целые рубли). */
  priceByn: number;
  /** Заголовок на карточке. */
  label: string;
  /** Подпись под ценой. */
  sub: string;
  /** Бейдж «выгодно/популярно» — необязательно. */
  badge?: string;
}

/** Разовые пакеты примерок. Headline — «15 примерок» из модели founder. */
export const CREDIT_PACKS: CreditPack[] = [
  { id: "p15", views: 15, priceByn: 20, label: "15 примерок", sub: "разовый платёж", badge: "Популярно" },
];

export interface ProPlan {
  priceByn: number;
  /** Период списания (для подписки). */
  periodDays: number;
  label: string;
  /** Короткое описание. */
  blurb: string;
}

/** Подписка PRO — безлимитные примерки + расширенные функции.
    Цена — ДЕМО-плейсхолдер, уточнить у founder. */
export const PRO_PLAN: ProPlan = {
  priceByn: 49,
  periodDays: 30,
  label: "PRO",
  blurb: "Безлимитные примерки + загрузка своих фото в 3D + AI-дизайнер",
};

/** Формат цены для UI: «20 BYN», «49 BYN/мес». */
export function formatByn(byn: number, perMonth = false): string {
  return `${byn} BYN${perMonth ? "/мес" : ""}`;
}
