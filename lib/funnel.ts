/**
 * Воронка AR для продавца: просмотр → запуск AR → поставили в комнате → заявка.
 *
 * Приватность (99-З): только обезличенные счётчики. Храним id товара, шаг,
 * источник (qr / embed / web) и случайный id сессии (тот же cookie, что уже
 * используется для лимита AR) — без IP, user_id, user-agent и контактов.
 * Сессия нужна только для дедупликации: один шаг одной сессии по одному
 * товару считается раз в сутки, иначе обновление страницы раздувает цифры.
 */
import type Database from "better-sqlite3";

export const FUNNEL_STEPS = ["view", "ar_start", "placed", "inquiry"] as const;
export type FunnelStep = (typeof FUNNEL_STEPS)[number];
export const FUNNEL_SOURCES = ["web", "qr", "embed"] as const;
export type FunnelSource = (typeof FUNNEL_SOURCES)[number];

export function ensureFunnelSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS funnel_events (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      step       TEXT NOT NULL CHECK (step IN ('view','ar_start','placed','inquiry')),
      source     TEXT NOT NULL DEFAULT 'web' CHECK (source IN ('web','qr','embed')),
      session_id TEXT NOT NULL,
      day        TEXT NOT NULL DEFAULT (date('now')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_funnel_dedupe ON funnel_events(session_id, product_id, step, day);
    CREATE INDEX IF NOT EXISTS idx_funnel_product ON funnel_events(product_id, created_at);
  `);
}

export function parseSource(v: unknown): FunnelSource {
  return (FUNNEL_SOURCES as readonly string[]).includes(v as string) ? (v as FunnelSource) : "web";
}

/** Никогда не бросает: аналитика не должна ломать AR или заявку. */
export function trackFunnel(db: Database.Database, sessionId: string | undefined, productId: number, step: FunnelStep, source: FunnelSource = "web"): void {
  if (!sessionId) return;
  try {
    db.prepare(
      "INSERT OR IGNORE INTO funnel_events (product_id, step, source, session_id) VALUES (?, ?, ?, ?)"
    ).run(productId, step, source, sessionId);
  } catch (e) {
    console.warn(`[funnel] skip ${step}: ${(e as Error).message}`);
  }
}

export interface FunnelTotals { view: number; ar_start: number; placed: number; inquiry: number }

/** Сводка по продавцу за N дней: всего и отдельно пришедшие по QR. */
export function sellerFunnel(db: Database.Database, sellerId: number, days: number): { all: FunnelTotals; qr: FunnelTotals } {
  const rows = db.prepare(`
    SELECT fe.step, fe.source = 'qr' AS is_qr, count(*) AS c
    FROM funnel_events fe JOIN products p ON p.id = fe.product_id
    WHERE p.seller_id = ? AND fe.created_at >= datetime('now', '-' || ? || ' days')
    GROUP BY fe.step, is_qr
  `).all(sellerId, days) as { step: FunnelStep; is_qr: number; c: number }[];
  const zero = (): FunnelTotals => ({ view: 0, ar_start: 0, placed: 0, inquiry: 0 });
  const all = zero(), qr = zero();
  for (const r of rows) {
    all[r.step] += r.c;
    if (r.is_qr) qr[r.step] += r.c;
  }
  return { all, qr };
}
