import express from "express";
import { createServer as createViteServer } from "vite";
import http from "http";
import { WebSocketServer, WebSocket } from "ws";
import path from "path";
import fs from "fs";
import Database from "better-sqlite3";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import compression from "compression";
import hpp from "hpp";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import cookieParser from "cookie-parser";
import { randomUUID } from "crypto";

import { authRouter }    from "./routes/auth.js";
import { catalogRouter } from "./routes/catalog.js";
import { arRouter }      from "./routes/ar.js";
import { sellerRouter }  from "./routes/seller.js";
import { socialRouter }   from "./routes/social.js";
import { CITIES, SEO_CATEGORIES, CITY_BY_SLUG } from "./src/lib/cities.js";
import { CATEGORY_BY_SLUG, VALID_CATEGORIES } from "./src/lib/categories.js";
import { adminRouter }    from "./routes/admin.js";
import { aiRouter }       from "./routes/ai.js";
import { paymentsRouter } from "./routes/payments.js";
import { leadsRouter }    from "./routes/leads.js";
import { storageRouter }   from "./routes/storage.js";
import { referralsRouter } from "./routes/referrals.js";
import { importRouter }    from "./routes/import.js";
import { pushRouter }      from "./routes/push.js";
import { telegramRouter }  from "./routes/telegram.js";
import { setupBotWebhook } from "./lib/telegram.js";
import { watermarkGlb } from "./lib/watermark-glb.js";
import { readFile, writeFile, rename, readdir } from "fs/promises";

/** Boot-time idempotent watermark on uploaded GLBs. Throttled to one at a time. */
async function watermarkUploadsOnBoot(): Promise<void> {
  const dir = path.join(process.cwd(), "public", "models", "uploads");
  if (!fs.existsSync(dir)) return;
  const files = (await readdir(dir)).filter(f => /\.glb$/i.test(f));
  let done = 0, skipped = 0;
  for (const name of files) {
    const full = path.join(dir, name);
    try {
      const buf = await readFile(full);
      if (buf.includes(Buffer.from("ardesign-watermark"))) { skipped++; continue; }
      const out = await watermarkGlb(buf);
      if (out.length === buf.length) { skipped++; continue; }
      await rename(full, full + ".bak");
      await writeFile(full, Buffer.from(out));
      done++;
    } catch { /* пропускаем — не блокируем boot */ }
  }
  if (done > 0 || skipped > 0) console.log(`[watermark] boot pass: +${done}, skipped ${skipped}`);
}
import { inquiryRouter }   from "./routes/inquiries.js";
import { arHistoryRouter }  from "./routes/arHistory.js";
import { roomsRouter }      from "./routes/rooms.js";
import { startAgents }      from "./lib/agents.js";
import { ensureFunnelSchema } from "./lib/funnel.js";
import { brandMarkSvg } from "./lib/brand-mark.js";
import type { SafeUserRow, JwtPayload, AuthRequest } from "./routes/_types.js";
import { isOwner, hasPermission, syncOwnerFlag } from "./lib/staff.js";
import { PERMISSION_KEYS, type Permission } from "./src/lib/permissions.js";
import { staffRouter } from "./routes/staff.js";

// ─── Config ────────────────────────────────────────────────────────────────
const isProd = process.env.NODE_ENV === "production";
const JWT_ALGO = "HS256" as const;
if (!process.env.JWT_SECRET) {
  if (isProd) throw new Error("FATAL: JWT_SECRET env var not set. Refusing to start.");
  console.warn("⚠  JWT_SECRET not set — using insecure default (dev only).");
}
const JWT_SECRET    = process.env.JWT_SECRET || "argentum-dev-secret-change-in-prod";
const PORT          = Number(process.env.PORT) || 3000;
const SESSION_COOKIE = "sid";
const FREE_AR_LIMIT  = 3;

// ─── Database ──────────────────────────────────────────────────────────────
const db = new Database(process.env.DATABASE_URL || "database.db");
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    email         TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role          TEXT CHECK(role IN ('user','seller','admin')) DEFAULT 'user',
    plan          TEXT CHECK(plan IN ('free','pro')) DEFAULT 'free',
    plan_ends_at  DATETIME,
    ar_credits    INTEGER DEFAULT 0,
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
    consent_given_at DATETIME,
    consent_ip    TEXT,
    consent_version TEXT DEFAULT '1.0'
  );
  CREATE TABLE IF NOT EXISTS manufacturers (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    name      TEXT NOT NULL,
    slug      TEXT UNIQUE NOT NULL,
    logo_url  TEXT,
    is_active BOOLEAN DEFAULT 1
  );
  CREATE TABLE IF NOT EXISTS products (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    name            TEXT NOT NULL,
    description     TEXT,
    model_url       TEXT NOT NULL,
    thumbnail_url   TEXT,
    price           REAL,
    category        TEXT NOT NULL,
    manufacturer_id INTEGER REFERENCES manufacturers(id),
    seller_id       INTEGER REFERENCES users(id),
    width_mm        INTEGER DEFAULT 900,
    height_mm       INTEGER DEFAULT 2050,
    depth_mm        INTEGER DEFAULT 40,
    is_active       BOOLEAN DEFAULT 1,
    created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS sessions (
    id            TEXT PRIMARY KEY,
    user_id       INTEGER REFERENCES users(id),
    ref_seller_id INTEGER REFERENCES users(id),
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS ar_views (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT REFERENCES sessions(id),
    user_id    INTEGER REFERENCES users(id),
    model_id   INTEGER REFERENCES products(id),
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  -- Заявки покупателей («Купить» → контакт продавцу). Раньше были
  -- fire-and-forget (email+TG) — теперь персистим для воронки конверсии:
  -- AR-просмотр → заявка → (offline) продажа. converted=1 продавец ставит
  -- вручную, когда сделка закрыта (покупка офлайн авто-трекингу не поддаётся).
  CREATE TABLE IF NOT EXISTS inquiries (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id  INTEGER REFERENCES products(id),
    seller_id   INTEGER REFERENCES users(id),
    buyer_name  TEXT,
    buyer_contact TEXT,
    converted   INTEGER DEFAULT 0,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_inquiries_seller ON inquiries(seller_id);
  CREATE TABLE IF NOT EXISTS referral_links (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    seller_id        INTEGER REFERENCES users(id),
    model_id         INTEGER REFERENCES products(id),
    slug             TEXT UNIQUE NOT NULL,
    discount_percent INTEGER DEFAULT 0,
    is_active        BOOLEAN DEFAULT 1,
    created_at       DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS votes (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    product_a  INTEGER NOT NULL REFERENCES products(id),
    product_b  INTEGER NOT NULL REFERENCES products(id),
    choice     TEXT NOT NULL CHECK(choice IN ('a','b')),
    session_id TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS reviews (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    user_id    INTEGER REFERENCES users(id),
    session_id TEXT,
    rating     INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
    text       TEXT,
    ar_used    BOOLEAN DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS audit_log (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER REFERENCES users(id),
    action     TEXT NOT NULL,
    target     TEXT,
    ip         TEXT,
    request_id TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_log(user_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_log(action, created_at DESC);
  CREATE TABLE IF NOT EXISTS webhook_received (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    event_uid    TEXT UNIQUE NOT NULL,
    received_at  DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  -- Source of truth for every BePaid checkout we created. Webhook verifies
  -- amount/currency against this table before granting Pro/credits — replays
  -- with tampered amount cannot upgrade an account to a 1-kopeck plan.
  CREATE TABLE IF NOT EXISTS payment_orders (
    id           TEXT PRIMARY KEY,           -- order_id we sent to BePaid
    user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind         TEXT NOT NULL,              -- 'pro' | 'credits'
    pack_size    INTEGER,                    -- AR views for credits packs
    amount       INTEGER NOT NULL,           -- kopecks (BYN minor units)
    currency     TEXT NOT NULL DEFAULT 'BYN',
    status       TEXT NOT NULL DEFAULT 'pending', -- 'pending' | 'paid' | 'failed'
    created_at   DATETIME DEFAULT CURRENT_TIMESTAMP,
    paid_at      DATETIME
  );
  CREATE INDEX IF NOT EXISTS idx_payment_orders_user ON payment_orders(user_id, created_at DESC);
  CREATE TABLE IF NOT EXISTS ar_history (
    id          TEXT PRIMARY KEY,
    user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    product_id  INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    thumbnail   TEXT NOT NULL,
    ar_state    TEXT NOT NULL DEFAULT '{}',
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_ar_history_user ON ar_history(user_id, created_at DESC);
`);

// ─── Migrations (idempotent) ────────────────────────────────────────────────
try { db.exec("ALTER TABLE users ADD COLUMN ar_credits INTEGER DEFAULT 0"); } catch { /* already exists */ }
try { db.exec("ALTER TABLE users ADD COLUMN company_name TEXT"); } catch { /* already exists */ }
try { db.exec("ALTER TABLE users ADD COLUMN company_country TEXT DEFAULT 'BY'"); } catch { /* already exists */ }
// Buyer-to-buyer referral: invitee.referred_by = inviter.id. Inviter
// receives +1 AR credit (capped at FREE_AR_LIMIT × 5) the first time the
// invitee successfully completes an AR placement. One reward per invitee.
try { db.exec("ALTER TABLE users ADD COLUMN referred_by INTEGER REFERENCES users(id)"); } catch { /* already exists */ }
try { db.exec("ALTER TABLE users ADD COLUMN referral_rewarded INTEGER DEFAULT 0"); } catch { /* already exists */ }
try { db.exec("CREATE INDEX IF NOT EXISTS idx_users_referred_by ON users(referred_by)"); } catch { /* already exists */ }
try { db.exec("ALTER TABLE products ADD COLUMN forecast_views_next_week INTEGER DEFAULT 0"); } catch { /* already exists */ }

// B2B-leads — расширение таблицы leads под заявки от магазинов.
// УНП (учётный номер плательщика) — 9 цифр, выдаёт МНС РБ. Уникальность по УНП
// блокирует повторные заявки с одного юр.лица (anti-spam от недобросовестных
// магазинов). Для AR-evaluator формы поля остаются NULL — backward-compat.
try { db.exec("ALTER TABLE leads ADD COLUMN phone TEXT"); } catch { /* already exists */ }
try { db.exec("ALTER TABLE leads ADD COLUMN company_name TEXT"); } catch { /* already exists */ }
try { db.exec("ALTER TABLE leads ADD COLUMN unp TEXT"); } catch { /* already exists */ }
try { db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_leads_unp ON leads(unp) WHERE unp IS NOT NULL"); } catch { /* */ }

// Passwordless auth — Telegram Login Widget + email magic-code.
// telegram_id: Telegram numeric user id (UNIQUE — one TG account per ARdesign).
// auth_method: which channel created the user ('password' | 'telegram' | 'email').
try { db.exec("ALTER TABLE users ADD COLUMN telegram_id INTEGER"); } catch { /* already exists */ }
try { db.exec("ALTER TABLE users ADD COLUMN telegram_username TEXT"); } catch { /* already exists */ }
try { db.exec("ALTER TABLE users ADD COLUMN display_name TEXT"); } catch { /* already exists */ }
try { db.exec("ALTER TABLE users ADD COLUMN auth_method TEXT DEFAULT 'password'"); } catch { /* already exists */ }
try { db.exec("ALTER TABLE users ADD COLUMN email_verified INTEGER DEFAULT 0"); } catch { /* already exists */ }

// ── Кабинет владельца: помощники и гранулярные права ────────────────────────
// is_owner — флаг владельца (синхронизируется с FOUNDER_EMAIL / TELEGRAM_CHAT_ID).
// prev_role — роль до назначения помощником (для возврата при отзыве).
try { db.exec("ALTER TABLE users ADD COLUMN is_owner INTEGER DEFAULT 0"); } catch { /* already exists */ }
try { db.exec("ALTER TABLE users ADD COLUMN prev_role TEXT"); } catch { /* already exists */ }
{
  const hadStaffTable = !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='staff_permissions'").get();
  db.exec(`
    CREATE TABLE IF NOT EXISTS staff_permissions (
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      permission TEXT NOT NULL,
      granted_by INTEGER,
      granted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, permission)
    );
  `);
  // ВАЖНО: уже существующие admin-ы (не владелец) получают ВСЕ права кроме staff,
  // чтобы никто не потерял доступ молча. Выполняется ОДИН раз — только в момент
  // создания таблицы (hadStaffTable=false), иначе перезапуск вернул бы права,
  // которые владелец сознательно отозвал.
  if (!hadStaffTable) {
    syncOwnerFlag(db);
    const legacy = db.prepare("SELECT id FROM users WHERE role = 'admin' AND COALESCE(is_owner, 0) = 0").all() as { id: number }[];
    const ins = db.prepare("INSERT OR IGNORE INTO staff_permissions (user_id, permission, granted_by) VALUES (?, ?, NULL)");
    for (const u of legacy) for (const k of PERMISSION_KEYS) ins.run(u.id, k);
  }
  if (!syncOwnerFlag(db)) {
    console.warn("[staff] В БД нет владельца: задайте FOUNDER_EMAIL / TELEGRAM_CHAT_ID (админ-аккаунт) — иначе управлять помощниками некому.");
  }
}
// Текст сообщения покупателя в заявке — раньше не сохранялся (только email/TG).
try { db.exec("ALTER TABLE inquiries ADD COLUMN message TEXT"); } catch { /* already exists */ }
try { db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_telegram_id ON users(telegram_id) WHERE telegram_id IS NOT NULL"); } catch { /* */ }

// auth_tokens — one-time codes for email magic-link (and later SMS-OTP).
// kind: 'email' | 'phone'. identifier: lowercased email or E.164 phone.
// code_hash: SHA-256(code+identifier+JWT_SECRET) so a DB leak doesn't expose
// the 6-digit code to spam friend-of-friend attempts.
db.exec(`
  CREATE TABLE IF NOT EXISTS auth_tokens (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    kind        TEXT NOT NULL,
    identifier  TEXT NOT NULL,
    code_hash   TEXT NOT NULL,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
    expires_at  DATETIME NOT NULL,
    consumed_at DATETIME,
    attempts    INTEGER DEFAULT 0,
    created_ip  TEXT
  );
  CREATE INDEX IF NOT EXISTS idx_auth_tokens_lookup ON auth_tokens(kind, identifier, consumed_at);
  CREATE INDEX IF NOT EXISTS idx_auth_tokens_expiry ON auth_tokens(expires_at);
`);

// saved_rooms — server-side mirror of localStorage rooms. Synced when the
// buyer signs in (one PUSH/MERGE per session). Cross-device portability is
// the only reason to register, so this is the lynchpin of the auth value-prop.
// `id` is the CLIENT-generated UUID — same id across devices ⇒ same row,
// merge by last-writer-wins on `updated_at`.
// `product_ids_json` keeps the most-recent-first order in a single column;
// 6-50 ids per room, denormalising avoids a join + an N×items.length write
// on every sync. If we ever need per-item analytics, split into room_items.
db.exec(`
  CREATE TABLE IF NOT EXISTS saved_rooms (
    id               TEXT PRIMARY KEY,
    user_id          INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name             TEXT NOT NULL,
    created_at       DATETIME NOT NULL,
    updated_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    product_ids_json TEXT NOT NULL DEFAULT '[]'
  );
  CREATE INDEX IF NOT EXISTS idx_saved_rooms_user ON saved_rooms(user_id, updated_at DESC);
`);

// «Share my room» — публичная ссылка вида /r/abc123 для одной комнаты.
// Раздельная таблица: не привязана к saved_rooms (комната может быть локальной
// только в браузере). Хранит снимок (product_ids + name) — изменения комнаты
// у владельца НЕ автоматически обновляют шаринг (snapshot-семантика).
db.exec(`
  CREATE TABLE IF NOT EXISTS room_shares (
    slug             TEXT PRIMARY KEY,
    name             TEXT NOT NULL,
    product_ids_json TEXT NOT NULL DEFAULT '[]',
    owner_user_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
    views            INTEGER NOT NULL DEFAULT 0,
    created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_room_shares_owner ON room_shares(owner_user_id);
`);

// ar_insights — AR Scout market intelligence entries
db.exec(`
  CREATE TABLE IF NOT EXISTS ar_insights (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    insight_type TEXT NOT NULL DEFAULT 'improvement',
    title        TEXT NOT NULL,
    description  TEXT NOT NULL,
    priority     TEXT CHECK(priority IN ('high','medium','low')) DEFAULT 'medium',
    source_app   TEXT,
    created_at   DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_insights_priority ON ar_insights(priority, created_at DESC);
`);

// Ensure tables that are lazily created by routes exist at startup
// (prevents prepared-statement failures on first boot before routes mount)
db.exec(`
  CREATE TABLE IF NOT EXISTS wishlist (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, product_id)
  );
  CREATE INDEX IF NOT EXISTS idx_wishlist_user ON wishlist(user_id);
  -- Per-product custom colour palette: each row is either a RAL preset
  -- (ral_code set) or a seller-defined hex (ral_code NULL). Buyers see all
  -- rows for a product as a chooser; the AR coloriser tints the GLB by hex.
  CREATE TABLE IF NOT EXISTS product_colors (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id  INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    hex         TEXT NOT NULL,
    name        TEXT NOT NULL,
    ral_code    TEXT,
    sort_order  INTEGER DEFAULT 0,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_product_colors_product ON product_colors(product_id, sort_order);
  -- Lead-magnet email captures (e.g. AR-оценщик landing pre-launch).
  -- Distinct from users table — these are anonymous prospects who haven't
  -- signed up yet. UNIQUE(email, source) lets us know about return visits.
  CREATE TABLE IF NOT EXISTS leads (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    email      TEXT NOT NULL,
    source     TEXT NOT NULL,
    consent    INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(email, source)
  );
  CREATE INDEX IF NOT EXISTS idx_leads_source ON leads(source, created_at DESC);
  -- Telegram bot-login: deep-link через t.me/<bot>?start=login_<token>.
  -- Создаётся ПЕРЕД походом в Telegram, заполняется sid_to_set в webhook
  -- после /start login_TOKEN (мы узнаём telegram_id отправителя, находим/
  -- создаём user, выписываем сессию, кладём sid сюда). UI пуллит этот sid
  -- по token, ставит cookie → залогинен. Работает БЕЗ widget'а и /setdomain.
  CREATE TABLE IF NOT EXISTS telegram_login_tokens (
    token       TEXT PRIMARY KEY,
    sid_to_set  TEXT,
    user_id     INTEGER,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
    expires_at  DATETIME NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_tgtok_expires ON telegram_login_tokens(expires_at);
  -- Привязка Telegram к существующему аккаунту продавца (email/пароль):
  -- кабинет выдаёт t.me/<bot>?start=link_TOKEN, бот проставляет telegram_id →
  -- заявки уходят продавцу в Telegram мгновенно (routes/inquiries.ts).
  CREATE TABLE IF NOT EXISTS telegram_link_tokens (
    token      TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at DATETIME NOT NULL
  );
  CREATE TABLE IF NOT EXISTS push_subscriptions (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    endpoint   TEXT NOT NULL,
    p256dh     TEXT NOT NULL,
    auth       TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, endpoint)
  );
  CREATE INDEX IF NOT EXISTS idx_push_user ON push_subscriptions(user_id);
  CREATE TABLE IF NOT EXISTS seller_invites (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    code       TEXT NOT NULL UNIQUE,
    trial_days INTEGER NOT NULL DEFAULT 30,
    max_uses   INTEGER NOT NULL DEFAULT 1,
    used_count INTEGER NOT NULL DEFAULT 0,
    note       TEXT,
    created_by INTEGER REFERENCES users(id),
    expires_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

ensureFunnelSchema(db);

// ─── Performance indexes (idempotent — IF NOT EXISTS) ─────────────────────
db.exec(`
  CREATE INDEX IF NOT EXISTS idx_products_seller     ON products(seller_id, is_active);
  CREATE INDEX IF NOT EXISTS idx_products_category   ON products(category, is_active);
  CREATE INDEX IF NOT EXISTS idx_products_mfr        ON products(manufacturer_id);
  CREATE INDEX IF NOT EXISTS idx_ar_views_user       ON ar_views(user_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_ar_views_model      ON ar_views(model_id);
  CREATE INDEX IF NOT EXISTS idx_ar_views_session    ON ar_views(session_id);
  CREATE INDEX IF NOT EXISTS idx_reviews_product     ON reviews(product_id);
  CREATE INDEX IF NOT EXISTS idx_reviews_user        ON reviews(user_id);
  CREATE INDEX IF NOT EXISTS idx_referrals_seller    ON referral_links(seller_id);
  CREATE INDEX IF NOT EXISTS idx_sessions_user       ON sessions(user_id);
  CREATE INDEX IF NOT EXISTS idx_votes_products      ON votes(product_a, product_b);
`);

// Recovery: fix ar_views if it has a stale REFERENCES "_products_old" FK
// (caused by a prior migration that ran without legacy_alter_table=ON)
{
  const avRow = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='ar_views'").get() as { sql: string } | undefined;
  if (avRow && avRow.sql.includes("_products_old")) {
    db.pragma("foreign_keys = OFF");
    try {
      db.exec(`
        CREATE TABLE IF NOT EXISTS ar_views_new (
          id         INTEGER PRIMARY KEY AUTOINCREMENT,
          session_id TEXT REFERENCES sessions(id),
          user_id    INTEGER REFERENCES users(id),
          model_id   INTEGER REFERENCES products(id),
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        INSERT INTO ar_views_new SELECT * FROM ar_views;
        DROP TABLE ar_views;
        ALTER TABLE ar_views_new RENAME TO ar_views;
      `);
      console.log("✓ Migration: repaired ar_views foreign key (was pointing at _products_old)");
    } finally {
      db.pragma("foreign_keys = ON");
    }
  }
}

// Drop legacy CHECK(category IN (...)) constraint on products.
// Category validation now lives in src/lib/categories.ts + Zod (lib/validate.ts)
// so the DB doesn't need to know the enum — adding categories never requires
// a schema migration. This block runs once on legacy DBs and is a no-op on
// fresh ones (CREATE TABLE above already has no CHECK constraint).
{
  // Recovery: if a previous migration was interrupted, _products_old may still exist
  const orphan = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='_products_old'").get();
  if (orphan) {
    const productsExists = db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='products'").get();
    if (!productsExists) {
      db.exec("ALTER TABLE _products_old RENAME TO products");
    } else {
      db.exec("DROP TABLE _products_old");
    }
  }

  const row = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='products'").get() as { sql: string } | undefined;
  if (row && /CHECK\s*\(\s*category\s+IN/i.test(row.sql)) {
    // legacy_alter_table = ON prevents SQLite 3.26+ from auto-rewriting
    // foreign-key references in other tables during RENAME.
    db.pragma("legacy_alter_table = ON");
    db.pragma("foreign_keys = OFF");
    try {
      // Read the actual current column list — the live schema may include
      // ALTER-added columns (e.g. forecast_views_next_week) that aren't in
      // any single CREATE TABLE statement. Hard-coding column names here is
      // exactly what broke the previous migration.
      const cols = (db.prepare("PRAGMA table_info(products)").all() as { name: string }[])
        .map(c => c.name);
      const colList = cols.map(c => `"${c}"`).join(", ");

      db.exec("ALTER TABLE products RENAME TO _products_old");
      db.exec(`CREATE TABLE products (
        id              INTEGER PRIMARY KEY AUTOINCREMENT,
        name            TEXT NOT NULL,
        description     TEXT,
        model_url       TEXT NOT NULL,
        thumbnail_url   TEXT,
        price           REAL,
        category        TEXT NOT NULL,
        manufacturer_id INTEGER REFERENCES manufacturers(id),
        seller_id       INTEGER REFERENCES users(id),
        width_mm        INTEGER DEFAULT 900,
        height_mm       INTEGER DEFAULT 2050,
        depth_mm        INTEGER DEFAULT 40,
        is_active       BOOLEAN DEFAULT 1,
        created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
      )`);
      // Re-add ALTER-injected columns so we can copy them. PRAGMA gave us
      // the live shape; recreate any column not in the base CREATE.
      const baseCols = new Set([
        "id","name","description","model_url","thumbnail_url","price",
        "category","manufacturer_id","seller_id","width_mm","height_mm",
        "depth_mm","is_active","created_at",
      ]);
      for (const c of cols) {
        if (!baseCols.has(c)) {
          // Column type is recoverable from PRAGMA; default to INTEGER 0
          // since the only ALTER-added column today is forecast_views_next_week.
          // If more get added later, extend this map.
          const type = c === "forecast_views_next_week" ? "INTEGER DEFAULT 0" : "TEXT";
          db.exec(`ALTER TABLE products ADD COLUMN "${c}" ${type}`); // safe-sql-name: c from PRAGMA, type from hardcoded map
        }
      }

      db.exec(`INSERT INTO products (${colList}) SELECT ${colList} FROM _products_old`); // safe-sql-name: colList built from PRAGMA
      db.exec("DROP TABLE _products_old");
      console.log("✓ Migration: dropped legacy products.category CHECK constraint");
    } finally {
      db.pragma("foreign_keys = ON");
      db.pragma("legacy_alter_table = OFF");
    }
  }
}

// ─── Helpers ───────────────────────────────────────────────────────────────
function dbCount(sql: string, ...params: unknown[]): number {
  return (db.prepare(sql).get(...params) as { c: number }).c;
}
function countArViews(user: SafeUserRow | null, sessionId: string): number {
  return user
    ? dbCount("SELECT count(*) as c FROM ar_views WHERE user_id = ? AND model_id > 0 AND model_id != -999", user.id)
    : dbCount("SELECT count(*) as c FROM ar_views WHERE session_id = ?", sessionId);
}
function createAuthToken(userId: number): string {
  return jwt.sign({ id: userId }, JWT_SECRET, { algorithm: JWT_ALGO, expiresIn: "7d" });
}
function parseId(val: unknown): number | null {
  const n = Number(val);
  return Number.isInteger(n) && n > 0 ? n : null;
}

// ─── Prepared Statements ───────────────────────────────────────────────────
const stmts = {
  getSession:    db.prepare("SELECT * FROM sessions WHERE id = ?"),
  createSession: db.prepare("INSERT INTO sessions (id, ref_seller_id) VALUES (?, ?)"),
  linkSessionUser: db.prepare("UPDATE sessions SET user_id = ? WHERE id = ?"),

  insertArView: db.prepare("INSERT INTO ar_views (session_id, user_id, model_id) VALUES (?, ?, ?)"),

  getManufacturers: db.prepare("SELECT * FROM manufacturers WHERE is_active = 1 ORDER BY name"),
  getManufacturersByCategory: db.prepare(`
    SELECT DISTINCT m.* FROM manufacturers m
    JOIN products p ON p.manufacturer_id = m.id
    WHERE p.category = ? AND p.is_active = 1 AND m.is_active = 1 ORDER BY m.name
  `),
  getManufacturerBySlug: db.prepare("SELECT * FROM manufacturers WHERE slug = ?"),

  getProducts: db.prepare("SELECT * FROM products WHERE is_active = 1 ORDER BY name"),
  getProductsByCategory: db.prepare("SELECT * FROM products WHERE category = ? AND is_active = 1 ORDER BY name"),
  getProductsByCategoryAndManufacturer: db.prepare("SELECT * FROM products WHERE category = ? AND manufacturer_id = ? AND is_active = 1 ORDER BY name"),
  getProductsBySellerSlug: db.prepare(`
    SELECT p.* FROM products p JOIN users u ON p.seller_id = u.id
    WHERE REPLACE(REPLACE(LOWER(u.email), '@', '-'), '.', '-') = ? AND p.is_active = 1 ORDER BY p.name
  `),
  getProductById: db.prepare(`
    SELECT p.*, m.name as manufacturer_name, m.slug as manufacturer_slug
    FROM products p LEFT JOIN manufacturers m ON p.manufacturer_id = m.id WHERE p.id = ?
  `),

  getReferralBySlug: db.prepare(`
    SELECT rl.*, u.email as seller_email FROM referral_links rl
    JOIN users u ON rl.seller_id = u.id WHERE rl.slug = ? AND rl.is_active = 1
  `),

  getUserByEmail: db.prepare("SELECT * FROM users WHERE email = ?"),
  getUserById:    db.prepare("SELECT id, email, role, plan, plan_ends_at, ar_credits, display_name, telegram_username, is_owner, telegram_id FROM users WHERE id = ?"),
  createUser:     db.prepare("INSERT INTO users (email, password_hash, role, consent_given_at, consent_ip, consent_version) VALUES (?, ?, ?, ?, ?, ?)"),

  checkProductActive:   db.prepare("SELECT id FROM products WHERE id = ? AND is_active = 1"),
  checkReviewByUser:    db.prepare("SELECT id FROM reviews WHERE product_id = ? AND user_id = ?"),
  checkReviewBySession: db.prepare("SELECT id FROM reviews WHERE product_id = ? AND session_id = ?"),
  checkBonusToday:      db.prepare("SELECT id FROM ar_views WHERE user_id = ? AND model_id = -999 AND date(created_at) = ?"),
  insertBonusView:      db.prepare("INSERT INTO ar_views (session_id, user_id, model_id) VALUES (?, ?, ?)"),
  creditBonus:          db.prepare("UPDATE users SET ar_credits = MIN(ar_credits + ?, ?) WHERE id = ?"),
};

// ─── Seed Data (only on fresh DB, NEVER in production) ────────────────────
// В продакшене пустая БД (новый сервер hoster.by) раньше получала аккаунты
// admin@ardesign.by / admin123 и seller@porta.by / seller123 — вход в админку
// по общеизвестному паролю — плюс 12 «товаров» реальных брендов с выдуманными
// ценами (МАРТ). Основатель получает роль admin через вход по Telegram
// (FOUNDER_EMAIL / TELEGRAM_CHAT_ID, routes/telegram.ts). Демо для стенда:
// SEED_DEMO=1.
if (dbCount("SELECT count(*) as c FROM products") === 0 && (!isProd || process.env.SEED_DEMO === "1")) {
  const adminHash  = bcrypt.hashSync("admin123", 10);
  const sellerHash = bcrypt.hashSync("seller123", 10);
  db.exec(`
    INSERT OR IGNORE INTO users (email, password_hash, role, consent_given_at, consent_version)
    VALUES ('admin@ardesign.by','${adminHash}','admin',datetime('now'),'1.0'),
           ('seller@porta.by','${sellerHash}','seller',datetime('now'),'1.0');
    INSERT OR IGNORE INTO manufacturers (name, slug) VALUES
      ('Porta Prima','porta-prima'), ('Torex','torex'), ('Металюкс','metalux');
  `);
  const mfrs = db.prepare("SELECT id, slug FROM manufacturers").all() as { id: number; slug: string }[];
  const sellerId = (db.prepare("SELECT id FROM users WHERE email='seller@porta.by'").get() as { id: number }).id;
  // Real GLB models from public/models/ — uploaded by seller
  const DEMO_MODELS = [
    { name: "Армада Форт",    cat: "entrance", mfr: "porta-prima", w: 960,  h: 2050, d: 75,  price: 890,  model: "/models/russian_entrance_door.glb" },
    { name: "Армада Стайл",   cat: "entrance", mfr: "porta-prima", w: 860,  h: 2050, d: 75,  price: 750,  model: "/models/door_with_frame.glb" },
    { name: "Торекс Тренд",   cat: "entrance", mfr: "torex",       w: 960,  h: 2100, d: 100, price: 1150, model: "/models/russian_entrance_door.glb" },
    { name: "Торекс Нео",     cat: "entrance", mfr: "torex",       w: 960,  h: 2050, d: 80,  price: 980,  model: "/models/wooden_door.glb" },
    { name: "Металюкс М80",   cat: "entrance", mfr: "metalux",     w: 860,  h: 2050, d: 90,  price: 620,  model: "/models/wooden_door.glb" },
    { name: "Металюкс М100",  cat: "entrance", mfr: "metalux",     w: 960,  h: 2100, d: 100, price: 780,  model: "/models/russian_entrance_door.glb" },
    { name: "Porta Econom",   cat: "interior", mfr: "porta-prima", w: 700,  h: 2000, d: 40,  price: 320,  model: "/models/painted_wooden_door__gameready_pbr.glb" },
    { name: "Porta Vintage",  cat: "interior", mfr: "porta-prima", w: 800,  h: 2000, d: 40,  price: 450,  model: "/models/door_with_frame.glb" },
    { name: "Torex Lite",     cat: "interior", mfr: "torex",       w: 700,  h: 2000, d: 35,  price: 290,  model: "/models/low_poly_psx_hinged_door.glb" },
    { name: "Torex Premium",  cat: "interior", mfr: "torex",       w: 900,  h: 2100, d: 45,  price: 540,  model: "/models/door_723.glb" },
    { name: "Металюкс Б4",    cat: "interior", mfr: "metalux",     w: 700,  h: 2000, d: 38,  price: 270,  model: "/models/low_poly_psx_hinged_door.glb" },
    { name: "Металюкс Б7",    cat: "interior", mfr: "metalux",     w: 800,  h: 2000, d: 40,  price: 340,  model: "/models/painted_wooden_door__gameready_pbr.glb" },
  ];
  const ins = db.prepare("INSERT INTO products (name,category,manufacturer_id,seller_id,width_mm,height_mm,depth_mm,price,model_url,description) VALUES (?,?,?,?,?,?,?,?,?,?)");
  for (const p of DEMO_MODELS) {
    const mfr = mfrs.find(m => m.slug === p.mfr);
    ins.run(p.name, p.cat, mfr?.id ?? null, sellerId, p.w, p.h, p.d, p.price,
      p.model,
      `${p.name} — надёжная ${p.cat === "entrance" ? "входная" : "межкомнатная"} дверь ${p.w}×${p.h}мм.`);
  }
  // Demo reviews
  const pid1 = (db.prepare("SELECT id FROM products LIMIT 1").get() as { id: number }).id;
  db.prepare("INSERT INTO reviews (product_id,rating,text,ar_used) VALUES (?,?,?,?)").run(pid1, 5, "Отличная дверь! Примерил через AR — сразу понял что подходит. Заказал.", 1);
  db.prepare("INSERT INTO reviews (product_id,rating,text,ar_used) VALUES (?,?,?,?)").run(pid1, 4, "Хорошее качество, установка прошла без проблем.", 0);
}

// ─── Express App ───────────────────────────────────────────────────────────
async function startServer() {
  const app = express();

  // Trust exactly one proxy (Nginx) so req.ip = real client IP, not 127.0.0.1.
  // Without this, express-rate-limit buckets ALL requests under the same IP.
  if (isProd) app.set("trust proxy", 1);

  // ── CORS — strict origin whitelist; dev defaults to localhost only ──────────
  const _rawOrigins = process.env.ALLOWED_ORIGINS || "";
  const ALLOWED_ORIGINS = new Set(
    (_rawOrigins ? _rawOrigins : "http://localhost:5173,http://localhost:3000")
      .split(",").map(s => s.trim()).filter(Boolean),
  );
  if (isProd && !process.env.ALLOWED_ORIGINS) {
    throw new Error("FATAL: ALLOWED_ORIGINS env var not set in production");
  }
  // Hard-fail in prod for vars whose absence makes critical features silently broken.
  if (isProd) {
    const requiredProd = ["APP_URL"] as const;
    for (const v of requiredProd) {
      if (!process.env[v]) throw new Error(`FATAL: ${v} env var not set in production`);
    }
    // Soft-warn for vars where graceful-degradation is acceptable but probably not desired.
    const recommendedProd = [
      ["API_URL",            "BePaid webhook URL — defaults to APP_URL"],
      ["BEPAID_SHOP_ID",     "Payments fall back to demo mode"],
      ["BEPAID_SHOP_KEY",    "Payments fall back to demo mode + webhook is no-op"],
      ["R2_BUCKET",          "Seller GLB uploads will fail at runtime"],
      ["SMTP_HOST",          "Welcome / payment-receipt emails won't send"],
      ["TELEGRAM_BOT_TOKEN", "Telegram login → 503; lead/payment notifications won't send"],
      ["TELEGRAM_CHAT_ID",   "Lead / new-seller / payment notifications won't reach founder"],
    ] as const;
    for (const [v, why] of recommendedProd) {
      if (!process.env[v]) console.warn(`[startup] WARN: ${v} not set — ${why}`);
    }
  }
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && ALLOWED_ORIGINS.has(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Credentials", "true");
      res.setHeader("Vary", "Origin");
    }
    if (req.method === "OPTIONS") {
      res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
      return res.sendStatus(204);
    }
    next();
  });

  // ── Compression (gzip/br — ~60% bandwidth saving on API + static) ────────
  app.use(compression({ level: 6, threshold: 512 }));

  // ── HTTP Parameter Pollution guard ────────────────────────────────────────
  app.use(hpp());

  // ── X-Request-ID (tracing, audit log correlation) ─────────────────────────
  app.use((req: AuthRequest, _res, next) => {
    req.requestId = req.headers["x-request-id"] as string | undefined
      ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    next();
  });

  // ── Security middleware ──────────────────────────────────────────────────
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc:  ["'self'"],
        // Dev: Vite HMR requires 'unsafe-inline' for injected bootstrap scripts
        // Публичные CDN (unpkg/jsdelivr) убраны: приложение их не использует, а
        // они отдают ЛЮБОЙ npm-пакет — при HTML-инъекции это обход CSP.
        scriptSrc:   ["'self'", "'wasm-unsafe-eval'",
                      ...(!isProd ? ["'unsafe-inline'"] : [])],
        // fonts.googleapis.com — stylesheet for Onest (loaded
        // from <link rel="stylesheet"> in index.html). Without this the page
        // falls back to the system sans-serif and the brutalist hero/ghost
        // type renders wrong.
        styleSrc:    ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        // images.unsplash.com — category artwork (carousel, catalog cards,
        // wishlist fallbacks, next-nudge). Centralised in src/lib/category-art.ts.
        imgSrc:      ["'self'", "data:", "blob:", "*.ardesign.by", "*.r2.dev",
                      "assets.meshy.ai", "cdn.meshy.ai", "*.cloudflare.com",
                      "https://images.unsplash.com"],
        // Meshy GLB models + R2 objects loaded by model-viewer
        connectSrc:  ["'self'", "blob:", "https://api.meshy.ai",
                      "https://*.r2.dev", "https://*.r2.cloudflarestorage.com",
                      "https://generativelanguage.googleapis.com",
                      ...(!isProd ? ["ws://localhost:*", "wss://localhost:*"] : ["wss://*.ardesign.by"])],
        // fonts.gstatic.com — actual .woff2 binaries for Google Fonts.
        fontSrc:     ["'self'", "data:", "https://fonts.gstatic.com"],
        objectSrc:   ["'none'"],
        mediaSrc:    ["'self'", "blob:"],
        workerSrc:   ["'self'", "blob:"],
        frameSrc:    ["'none'"],
        formAction:  ["'self'"],
        upgradeInsecureRequests: isProd ? [] : null,
      },
    },
    hsts: isProd ? { maxAge: 31536000, includeSubDomains: true, preload: true } : false,
    crossOriginEmbedderPolicy: false,
  }));

  // Higher body limit for 3D generation and product creation (base64 thumbnails)
  app.use("/api/seller/generate-3d", express.json({ limit: "10mb" }));
  app.use("/api/seller/products", express.json({ limit: "10mb" }));
  app.use("/api/ar/try-object", express.json({ limit: "10mb" }));
  // BePaid webhook — MUST use raw body for correct HMAC-SHA256 verification.
  // JSON.stringify(parsed body) has non-deterministic key order → signature mismatch.
  app.use("/api/payments/webhook", express.raw({ type: "application/json", limit: "50kb" }));
  app.use(express.json({ limit: "50kb" }));
  app.use(cookieParser());

  // ── Rate limiters ────────────────────────────────────────────────────────
  // /api/health is mounted before these limiters and is exempt.
  // In test runs (DISABLE_RATE_LIMIT=1) the limiters are replaced with no-ops
  // so Playwright's register/login bursts across specs don't hit 429.
  const RL_DISABLED = process.env.DISABLE_RATE_LIMIT === "1";
  const noopLimiter: import("express").RequestHandler = (_req, _res, next) => next();

  // Error-sink перехватчик: каждый 5xx ответ пушится в lib/error-sink, агент
  // makeErrorReporterAgent раз в 5 минут шлёт дайджест в Telegram founder'у.
  // Закрывает «тихие» сбои — раньше founder узнавал об ошибках от покупателя,
  // теперь telegram-чат сам кричит «×7 raw в /api/seller/upload-glb за 5 мин».
  app.use("/api", (req, res, next) => {
    res.on("finish", () => {
      if (res.statusCode >= 500) {
        void import("./lib/error-sink.js").then(({ recordError }) => {
          const route = req.baseUrl + (req.route?.path || req.path);
          recordError(
            `${req.method} ${route}`,
            `HTTP ${res.statusCode}`,
            { ip: req.ip ?? "?", ua: (req.get("user-agent") || "").slice(0, 60) },
          );
        }).catch(() => { /* ignore */ });
      }
    });
    next();
  });

  app.use("/api/", RL_DISABLED ? noopLimiter : rateLimit({
    // 1500/15мин на IP. Было 300: мобильные операторы РБ держат абонентов за
    // общими IP (CGNAT), одна сессия просмотра ≈150 запросов — несколько
    // покупателей на одном IP получали пустые страницы. Вход/регистрация
    // ограничены отдельным строгим лимитером ниже.
    windowMs: 15 * 60 * 1000, max: 1500, standardHeaders: true, legacyHeaders: false, message: { error: "Слишком много запросов — подождите немного" }, skip: (req) => req.path === "/health" }));
  // Auth rate-limit: 20 попыток/15мин на BRUTE-FORCE ручки (/login, /register,
   // /change-password). НЕ применяем к /telegram-bot/* (там нет brute-force —
  // start генерит токен, poll читает таблицу) и /passwordless/* (там свой
  // cooldown). Иначе пользователь, кликающий «Войти через бота», ловит 429.
  app.use("/api/auth/", RL_DISABLED ? noopLimiter : rateLimit({
    windowMs: 15 * 60 * 1000, max: 20,
    message: { error: "Слишком много попыток входа — попробуйте позже" },
    skip: (req) => /^\/(telegram-bot|passwordless|me|check-invite|my-ref-link|smtp-test|telegram-callback)/.test(req.path),
  }));
  const readLimiter = RL_DISABLED ? noopLimiter : rateLimit({ windowMs: 60 * 1000, max: 60, message: { error: "Слишком много запросов — подождите немного" } });

  // ── Session middleware ───────────────────────────────────────────────────
  const SESSION_MAX_AGE = 90 * 24 * 60 * 60 * 1000;
  // `secure` defaults to isProd, but CI runs the prod-mode server over plain
  // HTTP on 127.0.0.1 — Playwright's HTTP client refuses to send Secure
  // cookies over a non-https origin → /logout would lose its sid cookie.
  // Set COOKIE_SECURE=0 in test env to disable the flag without dropping
  // NODE_ENV=production (we still want to exercise the rest of the prod path).
  const COOKIE_SECURE = process.env.COOKIE_SECURE === "0" ? false :
                        process.env.COOKIE_SECURE === "1" ? true  : isProd;
  const cookieOpts = () => ({ httpOnly: true, sameSite: "lax" as const, secure: COOKIE_SECURE, maxAge: SESSION_MAX_AGE });

  function rotateSession(req: AuthRequest, res: express.Response, userId: number): string {
    const newSid = randomUUID();
    stmts.createSession.run(newSid, null);
    stmts.linkSessionUser.run(userId, newSid);
    res.cookie(SESSION_COOKIE, newSid, cookieOpts());
    req.sessionId = newSid;
    return newSid;
  }

  app.use("/api/", (req: AuthRequest, res, next) => {
    let sid = req.cookies[SESSION_COOKIE];
    if (!sid || typeof sid !== "string" || sid.length > 64 || !stmts.getSession.get(sid)) {
      sid = randomUUID();
      stmts.createSession.run(sid, null);
    }
    req.sessionId = sid;
    res.cookie(SESSION_COOKIE, sid, cookieOpts());
    next();
  });

  // ── Auth middleware ──────────────────────────────────────────────────────
  // Accepts EITHER Authorization: Bearer <JWT> OR sid cookie linked to a user
  // (set by register/login via rotateSession). Bearer takes precedence.
  function authenticate(req: AuthRequest, res: express.Response, next: express.NextFunction) {
    const token = req.headers.authorization?.split(" ")[1];
    if (token) {
      try {
        const decoded = jwt.verify(token, JWT_SECRET, { algorithms: [JWT_ALGO] }) as JwtPayload;
        const user = stmts.getUserById.get(decoded.id);
        if (!user) return res.status(401).json({ error: "Войдите в аккаунт" });
        req.user = user as SafeUserRow;
        return next();
      } catch {
        return res.status(401).json({ error: "Войдите в аккаунт" });
      }
    }
    // Fallback: session cookie → user_id linked via linkSessionUser
    const sid = req.cookies[SESSION_COOKIE];
    if (sid && typeof sid === "string") {
      const sess = stmts.getSession.get(sid) as { user_id: number | null } | undefined;
      if (sess?.user_id) {
        const user = stmts.getUserById.get(sess.user_id);
        if (user) {
          req.user = user as SafeUserRow;
          return next();
        }
      }
    }
    return res.status(401).json({ error: "Войдите в аккаунт" });
  }

  function optionalAuth(req: AuthRequest, _res: express.Response, next: express.NextFunction) {
    const token = req.headers.authorization?.split(" ")[1];
    if (token) {
      try {
        const decoded = jwt.verify(token, JWT_SECRET, { algorithms: [JWT_ALGO] }) as JwtPayload;
        req.user = (stmts.getUserById.get(decoded.id) || null) as SafeUserRow | undefined;
      } catch { /* invalid token — anonymous */ }
    }
    next();
  }

  function requireAdmin(req: AuthRequest, res: express.Response, next: express.NextFunction) {
    authenticate(req, res, () => {
      if (req.user?.role !== "admin") return res.status(403).json({ error: "Нет доступа" });
      next();
    });
  }

  // Право на раздел админки: владелец проходит всё, помощник — только с правом.
  function requirePermission(perm: Permission) {
    return (req: AuthRequest, res: express.Response, next: express.NextFunction) => {
      requireAdmin(req, res, () => {
        if (!hasPermission(db, req.user as Parameters<typeof hasPermission>[1], perm)) {
          return res.status(403).json({ error: "Нет права: " + perm });
        }
        next();
      });
    };
  }

  // Только владелец (управление помощниками).
  function requireOwner(req: AuthRequest, res: express.Response, next: express.NextFunction) {
    requireAdmin(req, res, () => {
      if (!isOwner(req.user as Parameters<typeof isOwner>[0])) {
        return res.status(403).json({ error: "Только для владельца" });
      }
      next();
    });
  }

  // ── Shared deps bundle ───────────────────────────────────────────────────
  const deps = {
    db, stmts,
    authenticate, optionalAuth, requireAdmin, requirePermission, requireOwner,
    parseId, rotateSession, createAuthToken,
    dbCount, countArViews,
    FREE_AR_LIMIT,
    MESHY_API_KEY: process.env.MESHY_API_KEY,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
    BEPAID_SHOP_ID: process.env.BEPAID_SHOP_ID,
    BEPAID_SHOP_KEY: process.env.BEPAID_SHOP_KEY,
    R2_ACCOUNT_ID:       process.env.R2_ACCOUNT_ID,
    R2_ACCESS_KEY_ID:    process.env.R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
    R2_BUCKET:           process.env.R2_BUCKET,
    R2_PUBLIC_URL:       process.env.R2_PUBLIC_URL,
    JWT_SECRET,
  };

  // ── Mount routers ────────────────────────────────────────────────────────
  app.use("/api/auth",    authRouter(deps));
  app.use("/api",         readLimiter, catalogRouter(deps));
  app.use("/api",         arRouter(deps));
  app.use("/api/seller",   sellerRouter(deps));
  app.use("/api",          socialRouter(deps));
  app.use("/api/admin/staff", staffRouter(deps));
  app.use("/api/admin",    requireAdmin, adminRouter(deps));
  app.use("/api/ai",       aiRouter(deps));
  app.use("/api/payments", paymentsRouter(deps));
  app.use("/api/leads",    leadsRouter(deps));
  app.use("/api/storage",   storageRouter(deps));
  app.use("/api/referrals", referralsRouter(deps));
  app.use("/api/import",    importRouter(deps));
  app.use("/api/push",      pushRouter(deps));
  app.use("/api/telegram",  telegramRouter(deps));
  app.use("/api/inquiries",   inquiryRouter(deps));
  app.use("/api/ar-history",  arHistoryRouter(deps));
  app.use("/api/rooms",       roomsRouter(deps));

  // ── Health endpoint ──────────────────────────────────────────────────────
  // Contract (matches tests/e2e/api.spec.ts): { ok: boolean, uptime: number, ... }
  // Расширенная диагностика — после 2 тихих сбоев (mailto в inline-кнопке,
  // рассинхрон TELEGRAM_WEBHOOK_SECRET) каждый критичный subsystem явно
  // выводит статус, чтобы их видно было одним curl'ом, а не журналами.
  app.get("/api/health", async (_req, res) => {
    try {
      const dbOk = (db.prepare("SELECT 1 as ok").get() as { ok: number }).ok === 1;
      const productCount = (db.prepare("SELECT COUNT(*) as c FROM products WHERE is_active=1").get() as { c: number }).c;
      const userCount    = (db.prepare("SELECT COUNT(*) as c FROM users").get() as { c: number }).c;
      const inquiries    = (db.prepare("SELECT COUNT(*) as c FROM inquiries").get() as { c: number }).c;
      const mem = process.memoryUsage();

      // Subsystems — true если СКОНФИГУРИРОВАНО. False = «выключено» (не ошибка).
      const subs = {
        db:               { configured: true,                                     status: dbOk ? "ok" : "error" },
        telegram_bot:     { configured: !!process.env.TELEGRAM_BOT_TOKEN,         status: process.env.TELEGRAM_BOT_TOKEN ? "ok" : "off" },
        telegram_chat:    { configured: !!process.env.TELEGRAM_CHAT_ID,           status: process.env.TELEGRAM_CHAT_ID ? "ok" : "off" },
        telegram_webhook: { configured: !!process.env.TELEGRAM_WEBHOOK_SECRET,    status: process.env.TELEGRAM_WEBHOOK_SECRET ? "ok" : "off" },
        bepaid:           { configured: !!(process.env.BEPAID_SHOP_ID && process.env.BEPAID_SHOP_KEY), status: (process.env.BEPAID_SHOP_ID && process.env.BEPAID_SHOP_KEY) ? "ok" : "demo" },
        r2:               { configured: !!process.env.R2_BUCKET,                  status: process.env.R2_BUCKET ? "ok" : "off" },
        smtp:             { configured: !!process.env.SMTP_HOST,                  status: process.env.SMTP_HOST ? "ok" : "off" },
        jwt:              { configured: !!process.env.JWT_SECRET,                 status: process.env.JWT_SECRET ? "ok" : (isProd ? "error" : "dev") },
        app_url:          { configured: !!process.env.APP_URL,                    status: process.env.APP_URL ? "ok" : (isProd ? "error" : "dev") },
      };
      // ok=false если хоть один subsystem в error (но не off — это нормально:
      // например R2 опционален). Прод-проверки JWT/APP_URL — error если нет.
      const hasError = Object.values(subs).some(s => s.status === "error");
      const status = !dbOk || hasError ? "error" : "ok";

      res.status(status === "error" ? 503 : 200).json({
        ok: status === "ok",
        status,
        uptime: Math.floor(process.uptime()),
        db: dbOk ? "ok" : "error",
        products: productCount,
        users: userCount,
        inquiries,
        mem_mb: Math.round(mem.rss / 1024 / 1024),
        env: isProd ? "production" : "development",
        node: process.version,
        subsystems: subs,
        ts: new Date().toISOString(),
      });
    } catch (e) {
      res.status(503).json({ ok: false, status: "error", error: String(e) });
    }
  });

  // robots.txt: served from public/robots.txt (with explicit AI-bot allowlist).

  // ── SEO: dynamic OG / preview card SVG per product ──────────────────────
  // SVG works on Twitter/X, Discord, Slack, web previews. VK/Telegram preview
  // card prefers PNG — next iteration will rasterise via Sharp + cache to R2.
  // For MVP launch (PH / IndieHackers / Habr / dev TG channels), SVG suffices.
  app.get("/og/product/:id.svg", (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).end();
    const p = db.prepare(`
      SELECT p.name, p.price, p.category, p.width_mm, p.height_mm, p.depth_mm,
             m.name AS manufacturer_name
      FROM products p
      LEFT JOIN manufacturers m ON m.id = p.manufacturer_id
      WHERE p.id = ? AND p.is_active = 1
    `).get(id) as { name: string; price: number; category: string; width_mm: number; height_mm: number; depth_mm: number; manufacturer_name: string | null } | undefined;
    if (!p) return res.status(404).end();

    const esc = (s: string) => s
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    const name = esc(p.name).slice(0, 60);
    const mfr = p.manufacturer_name ? esc(p.manufacturer_name) : "ARdesign";
    const price = p.price.toLocaleString("ru-BY") + " BYN";
    const dims = `${p.width_mm}×${p.height_mm}${p.depth_mm ? `×${p.depth_mm}` : ""} мм`;

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0a0a12"/>
      <stop offset="100%" stop-color="#1a1a2e"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <!-- Знак «Диафрагма» (lib/brand-mark.ts) + название бренда -->
  ${brandMarkSvg({ x: 80, y: 76, size: 64, ink: "#FFFFFF", id: "pm" })}
  <text x="160" y="120" fill="#cbd0cc" font-family="Onest,sans-serif" font-size="30" font-weight="600" letter-spacing="-0.03em">ARdesign</text>
  <!-- Product name (max 2 lines, server-side wrap not done here — UI test on long names is on QA) -->
  <text x="80" y="320" fill="#fff" font-family="'Outfit',sans-serif" font-size="64" font-weight="600" letter-spacing="-0.02em">${name}</text>
  <text x="80" y="380" fill="#8e9ab0" font-family="'Inter',sans-serif" font-size="24" font-weight="400">${esc(mfr)} · ${dims}</text>
  <text x="80" y="490" fill="#0a84ff" font-family="'Inter',sans-serif" font-size="56" font-weight="700" letter-spacing="-0.01em">${price}</text>
  <text x="80" y="540" fill="#8e9ab0" font-family="'Inter',sans-serif" font-size="20" font-weight="400">Примерь в AR — без приложений</text>
  <text x="1120" y="570" fill="#5d6678" font-family="'Inter',sans-serif" font-size="18" font-weight="500" text-anchor="end">ardesign.by</text>
</svg>`;

    res.type("image/svg+xml")
      .setHeader("Cache-Control", "public, max-age=3600, stale-while-revalidate=86400")
      .send(svg);
  });

  // ── Branded share-card (JPEG) — для Telegram/VK/WhatsApp/Twitter OG ─────
  // SVG в OG ненадёжен (некоторые клиенты показывают серый квадрат), JPEG
  // работает везде. Композитим sharp'ом: photo+veil+brand+text. Кэш 1 час.
  app.get("/og/product/:id.jpg", async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).end();
    const p = db.prepare(`
      SELECT p.name, p.price, p.category, p.thumbnail_url,
             m.name AS manufacturer_name
      FROM products p
      LEFT JOIN manufacturers m ON m.id = p.manufacturer_id
      WHERE p.id = ? AND p.is_active = 1
    `).get(id) as { name: string; price: number; category: string; thumbnail_url: string | null; manufacturer_name: string | null } | undefined;
    if (!p) return res.status(404).end();

    try {
      const { buildShareCard } = await import("./lib/og-card.js");
      const path = await import("path");
      const publicDir = path.join(process.cwd(), "public");
      const jpeg = await buildShareCard({
        productId: id,
        productName: p.name,
        price: p.price,
        manufacturer: p.manufacturer_name ?? undefined,
        category: p.category,
        thumbnailPath: p.thumbnail_url ?? undefined,
        publicDir,
      });
      res.type("image/jpeg")
        .setHeader("Cache-Control", "public, max-age=3600, stale-while-revalidate=86400")
        .send(jpeg);
    } catch (e) {
      console.error("[og-card] generation failed:", (e as Error).message);
      res.status(500).end();
    }
  });

  // ── Landing share-cards (JPEG) — home / business / try для launch share ──
  // Расширение того же pipeline'а что и /og/product/:id.jpg — карточки для
  // главной/B2B/AR-оценщика. Используется в MetaTags как og:image, чтобы
  // VK/TG/PH RU/Twitter показывали branded preview на share.
  app.get("/og/:page.jpg", async (req, res) => {
    const page = req.params.page;
    if (page !== "home" && page !== "business" && page !== "try") return res.status(404).end();
    try {
      const { buildLandingShareCard } = await import("./lib/og-card.js");
      const path = await import("path");
      const jpeg = await buildLandingShareCard(page, path.join(process.cwd(), "public"));
      res.type("image/jpeg")
        .setHeader("Cache-Control", "public, max-age=3600, stale-while-revalidate=86400")
        .send(jpeg);
    } catch (e) {
      console.error("[og-landing] generation failed:", (e as Error).message);
      res.status(500).end();
    }
  });

  // ── SEO: dynamic sitemap.xml from active products ───────────────────────
  app.get("/sitemap.xml", (_req, res) => {
    const APP_URL = process.env.APP_URL || "https://ardesign.by";
    const now = new Date().toISOString().split("T")[0];
    const products = db.prepare(
      "SELECT id, name, category, created_at FROM products WHERE is_active = 1 ORDER BY created_at DESC"
    ).all() as { id: number; name: string; category: string; created_at: string }[];

    const staticUrls: { loc: string; lastmod?: string; priority: string; changefreq: string }[] = [
      { loc: APP_URL, priority: "1.0", changefreq: "daily" },
      { loc: `${APP_URL}/entrance`,  priority: "0.9", changefreq: "daily" },
      { loc: `${APP_URL}/interior`,  priority: "0.9", changefreq: "daily" },
      { loc: `${APP_URL}/furniture`, priority: "0.8", changefreq: "weekly" },
      { loc: `${APP_URL}/lighting`,  priority: "0.8", changefreq: "weekly" },
    ];

    // Programmatic SEO: 6 BY cities × 4 categories = 24 indexable city-scoped pages.
    // Higher priority on Minsk (largest market), tapers by population.
    const cityUrls: typeof staticUrls = CITIES.flatMap(c =>
      SEO_CATEGORIES.map(cat => ({
        loc: `${APP_URL}/c/${c.slug}/doors/${cat}`,
        priority: c.population > 1_000_000 ? "0.85" : "0.75",
        changefreq: "weekly",
      })),
    );

    const productUrls = products.map(p => ({
      loc: `${APP_URL}/model/${p.id}`,
      lastmod: p.created_at.split("T")[0] || now,
      priority: "0.7",
      changefreq: "monthly",
    }));

    const allUrls = [...staticUrls, ...cityUrls, ...productUrls];
    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...allUrls.map(u => [
        "  <url>",
        `    <loc>${u.loc}</loc>`,
        u.lastmod ? `    <lastmod>${u.lastmod}</lastmod>` : `    <lastmod>${now}</lastmod>`,
        `    <changefreq>${u.changefreq}</changefreq>`,
        `    <priority>${u.priority}</priority>`,
        "  </url>",
      ].join("\n")),
      "</urlset>",
    ].join("\n");

    res.type("application/xml")
      .setHeader("Cache-Control", "public, max-age=3600, stale-while-revalidate=86400")
      .send(xml);
  });

  // ── Vite dev / Static prod ───────────────────────────────────────────────
  // CLOSED_BETA gate (premortem Risk #7 mitigation): when set, all HTML
  // pageviews show a Coming Soon page with email capture; API endpoints
  // and static assets pass through unchanged. Bypass via `?invite=<code>`
  // query → sets HttpOnly cookie `beta_invite=1` (90-day). Public launch
  // is gated on БелГИЭ confirmation arriving on paper — only then unset.
  const CLOSED_BETA = process.env.CLOSED_BETA === "1";
  const BETA_INVITE_CODE = process.env.CLOSED_BETA_INVITE_CODE || "";
  // Verification-метатеги для Coming Soon заглушки: в CLOSED_BETA краулеры
  // Yandex/Google видят ИМЕННО эту страницу (а не SPA SHELL), поэтому тег
  // подтверждения прав должен быть и здесь — иначе «права не подтверждены»
  // до самого публичного запуска.
  const betaVerifyMeta = [
    process.env.VITE_YANDEX_VERIFY ? `<meta name="yandex-verification" content="${String(process.env.VITE_YANDEX_VERIFY).replace(/"/g, "")}">` : "",
    process.env.VITE_GOOGLE_VERIFY ? `<meta name="google-site-verification" content="${String(process.env.VITE_GOOGLE_VERIFY).replace(/"/g, "")}">` : "",
  ].filter(Boolean).join("");
  if (CLOSED_BETA) {
    app.use((req, res, next) => {
      // Pass through: API, static assets, OG SVGs, sitemap, robots, WS
      if (req.path.startsWith("/api/") || req.path.startsWith("/og/") ||
          req.path === "/sitemap.xml" || req.path === "/robots.txt" ||
          req.path === "/ws" || /\.[a-z0-9]{2,5}$/i.test(req.path)) {
        return next();
      }
      // Bypass via ?invite=<code> — принимаем либо общий CLOSED_BETA_INVITE_CODE,
      // либо персональный код из таблицы invite_codes (автогенерируется на
      // каждую B2B-заявку). Маркируем used_at при первом использовании.
      const invite = req.query.invite;
      if (typeof invite === "string" && invite.length >= 6) {
        const matchesShared = BETA_INVITE_CODE && invite === BETA_INVITE_CODE;
        let matchesPersonal = false;
        if (!matchesShared) {
          try {
            // Персональный seller-инвайт (auto-сгенерированный на B2B-заявку)
            // — пропускает в бету И при регистрации даёт роль seller. Один
            // код, две функции. Case-insensitive (коды в UI uppercase).
            const row = db.prepare(
              "SELECT code FROM seller_invites WHERE code = ? AND (expires_at IS NULL OR expires_at > datetime('now')) AND used_count < max_uses",
            ).get(invite.toUpperCase()) as { code?: string } | undefined;
            if (row?.code) matchesPersonal = true;
          } catch { /* table may not exist on cold install */ }
        }
        if (matchesShared || matchesPersonal) {
          res.cookie("beta_invite", "1", { httpOnly: true, sameSite: "lax", secure: isProd, maxAge: 90 * 24 * 60 * 60 * 1000 });
          return res.redirect(302, req.path);
        }
      }
      if (req.cookies?.beta_invite === "1") return next();
      // Bypass для залогиненных: если sid-cookie ведёт к сессии с user_id —
      // это владелец/продавец/админ, пускаем в полный сайт. Гейт — только для
      // анонимной публики. Так владелец не запирается в собственной бете.
      try {
        const sid = req.cookies?.[SESSION_COOKIE];
        if (sid) {
          const sess = stmts.getSession.get(sid) as { user_id?: number } | undefined;
          if (sess?.user_id) return next();
        }
      } catch { /* gate fail-closed: показываем Coming Soon */ }
      // Render Coming Soon page
      res.setHeader("Cache-Control", "no-store").type("html").send(`<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ARdesign — Скоро / Сначала примерь. Потом купи.</title>
<meta property="og:title" content="ARdesign — Сначала примерь. Потом купи."><meta property="og:description" content="WebAR-каталог мебели и дверей для Беларуси.">
${betaVerifyMeta}
<style>
*,*::before,*::after{box-sizing:border-box}html,body{margin:0;padding:0;background:radial-gradient(120% 80% at 50% 0%,#11182e 0%,#0a0e1a 60%);color:#e6e8ee;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Inter,Roboto,Helvetica,sans-serif;line-height:1.5;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:32px;-webkit-font-smoothing:antialiased}
.box{max-width:600px;text-align:center}
.brand{display:flex;align-items:center;justify-content:center;gap:14px;margin-bottom:40px}
.brand img{width:56px;height:56px;display:block}
.brand .name{font-size:30px;font-weight:800;letter-spacing:-.02em;color:#fff}
.brand .name b{color:#f97316;font-weight:800}
h1{font-size:clamp(38px,7vw,64px);letter-spacing:-.03em;line-height:1.05;margin:0 0 22px;color:#fff;font-weight:800}
.sub{color:#9aa3b8;font-size:clamp(16px,2.6vw,20px);margin:0 0 40px;max-width:460px;margin-left:auto;margin-right:auto}
.form{display:flex;gap:10px;margin:0 auto 16px;max-width:440px}
.form input{flex:1;background:#15192b;border:1px solid #232c42;color:#fff;padding:17px 18px;border-radius:12px;font-size:16px;outline:none;font-family:inherit}
.form input:focus{border-color:#f97316}
.form button{background:#f97316;color:#fff;border:0;padding:17px 28px;border-radius:12px;font-size:16px;font-weight:700;cursor:pointer;font-family:inherit;white-space:nowrap;transition:background .15s}
.form button:hover{background:#ea580c}
.note{font-size:14px;color:#6b7384;margin-top:28px}
.ok{color:#10b981;font-size:16px;margin-top:14px}
.err{color:#ef4444;font-size:15px;margin-top:8px}
footer{position:fixed;bottom:18px;left:0;right:0;text-align:center;color:#4b5363;font-size:12px}
</style></head><body><div class="box">
<div class="brand"><img src="/logo.svg" alt="ARdesign" width="56" height="56"><span class="name">AR<b>design</b></span></div>
<h1>Сначала примерь.<br>Потом купи.</h1>
<p class="sub">WebAR-каталог мебели и дверей для Беларуси.<br>Оставь email — пригласим первыми.</p>
<form class="form" id="f"><input type="email" name="email" placeholder="ваш@email.by" required autocomplete="email"><button type="submit">Жду</button></form>
<div id="msg"></div>
<p class="note">ardesign.by · ООО «АйСоур», УНП 291943813, г. Брест</p>
</div><footer>© 2026 АйСоур · Closed beta</footer>
<script>
document.getElementById("f").addEventListener("submit",async e=>{
  e.preventDefault();const fd=new FormData(e.target);const email=fd.get("email");
  const msg=document.getElementById("msg");msg.innerHTML="";
  try{const r=await fetch("/api/leads",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,source:"closed-beta-gate"})});
    if(r.ok){msg.innerHTML='<div class="ok">Добавили в список. Напишем на launch.</div>';e.target.reset()}
    else{msg.innerHTML='<div class="err">Не получилось. Попробуйте ещё раз.</div>'}
  }catch(_){msg.innerHTML='<div class="err">Сеть. Попробуйте через минуту.</div>'}
});
</script></body></html>`);
    });
  }

  if (!isProd) {
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: "spa" });
    app.use(vite.middlewares);
  } else {
    // index:false — `/` НЕ обслуживается express.static напрямую, а падает в
    // app.get("*") ниже, где в SHELL уже вшиты verification-метатеги. Иначе
    // краулер Yandex/Google на `/` получал бы сырой dist/index.html без
    // server-инъекции.
    app.use(express.static(path.join(process.cwd(), "dist"), { index: false }));

    // ── SEO shell: per-product meta + JSON-LD injection ────────────────────
    // The honest 80/20 of "SSR for SEO": we do NOT server-render the React
    // tree (weeks of rewrite for 0 traffic). We DO inject the SEO-critical
    // <title>, <meta description>, OG tags and Product/BreadcrumbList
    // JSON-LD into the static dist/index.html for product routes, so AI
    // crawlers (GPTBot/ClaudeBot/PerplexityBot/Googlebot) get correct
    // structured data before JS runs. The SPA hydrates on top for humans.
    const APP_URL = process.env.APP_URL || "https://ardesign.by";
    const esc = (s: string) => String(s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
    const SHELL_RAW = fs.readFileSync(path.join(process.cwd(), "dist/index.html"), "utf8");
    // Verification-метатеги (Yandex.Webmaster / Google Search Console) инжектим
    // СТАТИЧЕСКИ из process.env (systemd EnvironmentFile=.env.production).
    // Почему не JS: краулеры верификации НЕ исполняют JavaScript → тег,
    // созданный document.createElement, для них не существует («права не
    // подтверждены» даже когда значение есть в HTML внутри <script>).
    // Почему из env, а не из Vite-сборки: значение читается на старте процесса,
    // НЕ требует пересборки — добавил в .env.production + systemctl restart =
    // тег в выдаче. (Vite-подстановка %VITE_X% работает только в момент build.)
    const verifyMetas = [
      process.env.VITE_YANDEX_VERIFY ? `<meta name="yandex-verification" content="${esc(process.env.VITE_YANDEX_VERIFY)}" />` : "",
      process.env.VITE_GOOGLE_VERIFY ? `<meta name="google-site-verification" content="${esc(process.env.VITE_GOOGLE_VERIFY)}" />` : "",
    ].filter(Boolean).join("\n    ");
    const SHELL = verifyMetas
      ? SHELL_RAW.replace("</head>", `    ${verifyMetas}\n  </head>`)
      : SHELL_RAW;
    if (verifyMetas) console.log(`[seo] verification meta injected: yandex=${!!process.env.VITE_YANDEX_VERIFY} google=${!!process.env.VITE_GOOGLE_VERIFY}`);
    // Товар/категория/город переобъявляют эти теги ниже. Статические копии из
    // index.html шли ПЕРВЫМИ (canonical = главная!) → краулер без JS видел у
    // товара canonical на главную и описание главной. Убираем их из шелла.
    const stripStaticSeo = (html: string, keys: string[]) => keys.reduce((h, k) => h.replace(
      k === "canonical" ? /\s*<link rel="canonical"[^>]*>/ : new RegExp(`\\s*<meta (?:name|property)="${k}"[^>]*>`), ""), html);
    const SEO_KEYS = ["canonical", "description", "og:type", "og:url", "og:title", "og:description"];
    const SHELL_LISTING = stripStaticSeo(SHELL, SEO_KEYS);
    const SHELL_PRODUCT = stripStaticSeo(SHELL, [...SEO_KEYS, "og:image", "twitter:card"]);
    const PRODUCT_PATH    = /^\/(?:m|model)\/(\d+)\/?$/;
    // Чистые URL: /entrance, /furniture, /lighting. Старые /doors/* остались
    // как 301-редиректы (см. DoorsRedirect), здесь SEO-shell — только новые.
    const CATEGORY_PATH   = /^\/([a-z]+)\/?$/;
    const CITY_CAT_PATH   = /^\/c\/([a-z]+)\/doors\/([a-z]+)\/?$/;

    // Per-category citability descriptions (134-167 words, self-contained for AI citation).
    const CAT_DESCRIPTIONS: Record<string, string> = {
      entrance:  "ARdesign — WebAR-каталог входных дверей в Беларуси. Примерьте входную дверь в дополненной реальности прямо в браузере телефона, без установки приложения. Наведите камеру на дверной проём — выбранная модель появится в реальном масштабе. Работает на iOS через Apple Quick Look и на Android через Google Scene Viewer. Каталог содержит входные двери белорусских и российских производителей с актуальными ценами в BYN. Каждая карточка включает размеры полотна (ширина × высота), материал, цвет и кнопку «Примерить в AR». Бесплатный тариф — 3 AR-просмотра, Pro — безлимит за 20 BYN/мес.",
      interior:  "ARdesign — WebAR-каталог межкомнатных дверей в Беларуси. Примерьте межкомнатную дверь в дополненной реальности прямо в браузере — без приложений. Выберите модель, наведите камеру на проём — и дверь встанет в ваш интерьер в реальном размере. Поддерживаются iOS (Apple Quick Look) и Android (Google Scene Viewer). Каталог: двери-купе, распашные, стеклянные, под покраску. Цены в BYN, доставка по Беларуси. Бесплатный тариф — 3 AR-просмотра, Pro — безлимит за 20 BYN/мес.",
      furniture: "ARdesign — WebAR-каталог мебели в Беларуси. Примерьте диван, шкаф, стеллаж или стол в дополненной реальности прямо в браузере — до покупки. Наведите камеру на комнату — мебель появится в реальном масштабе. Работает без установки приложения: iOS Quick Look и Android Scene Viewer. Каталог: мебель для гостиной, спальни, кухни, кабинета. Актуальные цены в BYN, доставка по Беларуси. Бесплатно — 3 AR-просмотра, Pro — безлимит за 20 BYN/мес.",
      lighting:  "ARdesign — WebAR-каталог освещения в Беларуси. Примерьте люстру, бра или торшер в дополненной реальности прямо в браузере. Наведите камеру на потолок или стену — светильник появится в вашем интерьере в реальном размере. Работает без приложения: iOS Quick Look и Android Scene Viewer. Каталог: люстры, споты, трековые системы, настольные лампы. Цены в BYN. Бесплатно — 3 AR-просмотра, Pro — безлимит за 20 BYN/мес.",
      stairs:    "ARdesign — WebAR-каталог лестниц в Беларуси. Примерьте лестницу в дополненной реальности прямо в браузере — до заказа. Наведите камеру на проём или площадку — модель встанет в реальный масштаб вашего пространства. Поддерживается iOS (Quick Look) и Android (Scene Viewer), без установки приложения. Каталог: маршевые, винтовые, на больцах. Цены в BYN, индивидуальные размеры. Бесплатно — 3 AR-просмотра, Pro — безлимит за 20 BYN/мес.",
      fence:     "ARdesign — WebAR-каталог заборов и ограждений в Беларуси. Примерьте забор на своём участке в дополненной реальности прямо в браузере телефона. Наведите камеру на участок — секция ограждения встанет в реальный масштаб. Работает без приложения: iOS Quick Look и Android Scene Viewer. Каталог: сварные, кованые, сетчатые ограждения, еврозаборы. Цены в BYN, монтаж по Беларуси. Бесплатно — 3 AR-просмотра, Pro — безлимит за 20 BYN/мес.",
    };
    const CAT_FALLBACK_DESC = "ARdesign — WebAR-каталог для интерьера и экстерьера в Беларуси. Примерьте любой предмет в дополненной реальности прямо в браузере телефона — без установки приложения. Работает на iOS (Quick Look) и Android (Scene Viewer). Цены в BYN.";

    // Отсутствующий ФАЙЛ (модель, картинка, HDR, бандл) → честный 404, а не
    // SPA-шелл с кодом 200. Иначе загрузчик получает HTML вместо файла и
    // падает непонятно: так /models/env/studio_small.hdr (его не было в репо)
    // ронял ВСЕ 3D-модели на главной и странице товара. Только расширения
    // ассетов — у SPA-маршрутов расширений нет.
    // Неизвестный /api/* → JSON 404, а не SPA-шелл с кодом 200. Иначе клиент
    // получал HTML вместо JSON («Unexpected token <») и не понимал ошибку.
    // Стоит ПОСЛЕ всех API-роутеров (последний — /api/health выше).
    app.use("/api", (_req, res) => { res.status(404).json({ error: "Не найдено" }); });

    const MISSING_ASSET = /\.(glb|gltf|usdz|hdr|bin|ktx2|jpe?g|png|webp|avif|gif|svg|ico|mp4|webm|woff2?|ttf|js|css|map)$/i;
    app.get(MISSING_ASSET, (_req, res) => { res.status(404).type("text/plain").send("Not found"); });

    app.get("*", (req, res) => {
      // ── City + category page: /c/:city/doors/:category ──────────────────
      const mcc = req.path.match(CITY_CAT_PATH);
      if (mcc) {
        const citySlug = mcc[1];
        const catSlug  = mcc[2];
        const city = CITY_BY_SLUG[citySlug];
        const cat  = CATEGORY_BY_SLUG[catSlug];
        if (!city || !cat || !VALID_CATEGORIES.has(catSlug)) return res.send(SHELL);

        const products = (stmts.getProductsByCategory.all(catSlug) as
          { id: number; name: string; price: number; thumbnail_url?: string }[]).slice(0, 10);
        const canon = `${APP_URL}/c/${citySlug}/doors/${catSlug}`;
        const title = `${cat.ru} ${city.prepositional} — примерить в AR | ARdesign`;
        const descCity = `ARdesign — WebAR-каталог «${cat.ru}» ${city.prepositional}. ${CAT_DESCRIPTIONS[catSlug] ?? CAT_FALLBACK_DESC}`;
        const itemListJsonld = JSON.stringify({
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: `${cat.ru} ${city.prepositional}`,
          description: descCity,
          url: canon,
          numberOfItems: products.length,
          itemListElement: products.map((p, i) => ({
            "@type": "ListItem",
            position: i + 1,
            name: p.name,
            url: `${APP_URL}/model/${p.id}`,
            image: p.thumbnail_url,
          })),
        });
        const breadcrumb = JSON.stringify({
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Каталог", item: APP_URL },
            { "@type": "ListItem", position: 2, name: cat.ru, item: `${APP_URL}/${catSlug}` },
            { "@type": "ListItem", position: 3, name: `${cat.short} ${city.prepositional}`, item: canon },
          ],
        });
        const head = [
          `<title>${esc(title)}</title>`,
          `<meta name="description" content="${esc(descCity)}" />`,
          `<link rel="canonical" href="${canon}" />`,
          `<meta property="og:type" content="website" />`,
          `<meta property="og:title" content="${esc(title)}" />`,
          `<meta property="og:description" content="${esc(descCity)}" />`,
          `<meta property="og:url" content="${canon}" />`,
          `<script type="application/ld+json">${itemListJsonld}</script>`,
          `<script type="application/ld+json">${breadcrumb}</script>`,
        ].join("\n    ");
        const html = SHELL_LISTING
          .replace(/<title>[\s\S]*?<\/title>/, "")
          .replace("</head>", `    ${head}\n  </head>`);
        res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=3600");
        return res.send(html);
      }

      // ── Category page: /doors/:category ─────────────────────────────────
      const mc = req.path.match(CATEGORY_PATH);
      if (mc) {
        const catSlug = mc[1];
        const cat = CATEGORY_BY_SLUG[catSlug];
        if (!cat || !VALID_CATEGORIES.has(catSlug)) return res.send(SHELL);

        const products = (stmts.getProductsByCategory.all(catSlug) as
          { id: number; name: string; price: number; thumbnail_url?: string }[]).slice(0, 10);
        const canon = `${APP_URL}/${catSlug}`;
        const catDesc = CAT_DESCRIPTIONS[catSlug] ?? CAT_FALLBACK_DESC;
        const title = `${cat.ru} в AR — каталог Беларусь | ARdesign`;
        const itemListJsonld = JSON.stringify({
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: cat.ru,
          description: catDesc,
          url: canon,
          numberOfItems: products.length,
          itemListElement: products.map((p, i) => ({
            "@type": "ListItem",
            position: i + 1,
            name: p.name,
            url: `${APP_URL}/model/${p.id}`,
            image: p.thumbnail_url,
          })),
        });
        const breadcrumb = JSON.stringify({
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Каталог", item: APP_URL },
            { "@type": "ListItem", position: 2, name: cat.ru, item: canon },
          ],
        });
        const head = [
          `<title>${esc(title)}</title>`,
          `<meta name="description" content="${esc(catDesc)}" />`,
          `<link rel="canonical" href="${canon}" />`,
          `<meta property="og:type" content="website" />`,
          `<meta property="og:title" content="${esc(title)}" />`,
          `<meta property="og:description" content="${esc(catDesc)}" />`,
          `<meta property="og:url" content="${canon}" />`,
          `<script type="application/ld+json">${itemListJsonld}</script>`,
          `<script type="application/ld+json">${breadcrumb}</script>`,
        ].join("\n    ");
        const html = SHELL_LISTING
          .replace(/<title>[\s\S]*?<\/title>/, "")
          .replace("</head>", `    ${head}\n  </head>`);
        res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=3600");
        return res.send(html);
      }

      // ── Product page: /model/:id or /m/:id ───────────────────────────────
      const m = req.path.match(PRODUCT_PATH);
      if (!m) return res.send(SHELL);
      const id = parseInt(m[1], 10);
      const p = stmts.getProductById.get(id) as
        | { id: number; name: string; category: string; price: number;
            thumbnail_url?: string; manufacturer_name?: string } | undefined;
      if (!p) return res.send(SHELL);

      const title = `${esc(p.name)} — примерить в AR | ARdesign`;
      const desc  = `Примерьте «${esc(p.name)}» в дополненной реальности прямо в браузере — без приложения. Реальный размер в вашем интерьере до покупки. ARdesign, Беларусь.`;
      // Branded JPEG card гарантированно рендерится во всех соц-сетях
      // (raw thumbnail без бренда теряет ассоциацию с ARdesign).
      const img   = `${APP_URL}/og/product/${p.id}.jpg`;
      const canon = `${APP_URL}/model/${p.id}`;
      const jsonld = JSON.stringify({
        "@context": "https://schema.org",
        "@type": "Product",
        name: p.name,
        description: `Примерьте «${p.name}» в дополненной реальности прямо в браузере — без приложения. Реальный размер в вашем интерьере до покупки. ARdesign, Беларусь.`,
        category: CATEGORY_BY_SLUG[p.category]?.ru ?? p.category,
        image: img,
        // Честная разметка (аудит a7): бренд — только реальный производитель
        // (ARdesign — площадка, не бренд товара); Offer — только при цене > 0
        // и без «InStock»: наличие знает продавец, не площадка.
        ...(p.manufacturer_name ? { brand: { "@type": "Brand", name: p.manufacturer_name } } : {}),
        ...(p.price > 0 ? { offers: {
          "@type": "Offer",
          price: String(p.price),
          priceCurrency: "BYN",
          url: canon,
        } } : {}),
        subjectOf: {
          "@type": "3DModel",
          encodingFormat: ["model/gltf-binary"],
        },
      });
      const breadcrumb = JSON.stringify({
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Каталог", item: APP_URL },
          { "@type": "ListItem", position: 2, name: p.category, item: `${APP_URL}/${esc(p.category)}` },
          { "@type": "ListItem", position: 3, name: p.name, item: canon },
        ],
      });

      const head = [
        `<title>${title}</title>`,
        `<meta name="description" content="${desc}" />`,
        `<link rel="canonical" href="${canon}" />`,
        `<meta property="og:type" content="product" />`,
        `<meta property="og:title" content="${title}" />`,
        `<meta property="og:description" content="${desc}" />`,
        `<meta property="og:image" content="${img}" />`,
        `<meta property="og:url" content="${canon}" />`,
        `<meta name="twitter:card" content="summary_large_image" />`,
        `<script type="application/ld+json">${jsonld}</script>`,
        `<script type="application/ld+json">${breadcrumb}</script>`,
      ].join("\n    ");

      // Replace the static <title> then inject the rest before </head>.
      const html = SHELL_PRODUCT
        .replace(/<title>[\s\S]*?<\/title>/, "")
        .replace("</head>", `    ${head}\n  </head>`);
      res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=3600");
      res.send(html);
    });
  }

  // ── HTTP + WebSocket server ──────────────────────────────────────────────
  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: "/ws" });

  // Store active connections
  const clients = new Set<WebSocket>();
  wss.on("connection", (ws) => {
    clients.add(ws);
    ws.on("close", () => clients.delete(ws));
    ws.on("error", () => clients.delete(ws));
    // Send ping to keep alive
    ws.send(JSON.stringify({ type: "connected" }));
  });

  // Broadcast helper — exported via deps for routes to use
  function broadcast(event: { type: string; [k: string]: unknown }) {
    const msg = JSON.stringify(event);
    for (const client of clients) {
      if (client.readyState === WebSocket.OPEN) client.send(msg);
    }
  }

  // Intercept product creation/update to broadcast catalog changes
  const origRun = db.prepare("SELECT 1").constructor.prototype.run;
  // Lightweight approach: monkey-patch is risky; use a simpler event emitter instead
  // Route handlers call broadcastCatalogUpdate() after mutations
  app.locals.broadcast = broadcast;

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`ARdesign server running at http://localhost:${PORT} (WebSocket: /ws)`);
    // Start background agents after server is fully up
    startAgents(db);
    // Telegram webhook авто-регистрация (idempotent): сервер сам ставит webhook
    // у Telegram'а со СВОИМ значением TELEGRAM_WEBHOOK_SECRET → рассинхрон
    // между «секретом в URL setWebhook» и «секретом, который проверяет код»
    // становится физически невозможным. Fire-and-forget — Telegram-API сбой
    // не должен валить деплой. Лог в journalctl покажет результат.
    void setupBotWebhook();
    // Auto-watermark при старте сервера: пробегается по uploaded GLB,
    // вшивает «ARdesign» в новые. Fire-and-forget — не блокирует boot.
    // Дополняет deploy/update.sh: даже если деплой не запускал скрипт
    // (например, ручной systemctl restart), модели всё равно получат знак.
    void watermarkUploadsOnBoot().catch(e => console.warn("[watermark] boot skip:", (e as Error).message));
  });
}

startServer();
