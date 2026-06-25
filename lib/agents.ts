import type Database from "better-sqlite3";
import { catalogCache } from "./cache.js";

type Db = InstanceType<typeof Database>;

interface AgentConfig {
  db: Db;
  intervalMs: number;
  name: string;
  run: () => void;
}

class Agent {
  private timer: ReturnType<typeof setInterval> | null = null;
  constructor(private cfg: AgentConfig) {}

  start() {
    const boot = setTimeout(() => { this.safe(); }, 10_000);
    this.timer = setInterval(() => { this.safe(); }, this.cfg.intervalMs);
    return () => { clearTimeout(boot); if (this.timer) clearInterval(this.timer); };
  }

  private safe() {
    try { this.cfg.run(); }
    catch (e) { console.error(`[agent:${this.cfg.name}]`, (e as Error).message); }
  }
}

function makeSecurityScanAgent(db: Db) {
  const stmtThreats = db.prepare(`
    SELECT ip, COUNT(*) as c
    FROM audit_log
    WHERE action = 'login_fail' AND ip IS NOT NULL
      AND created_at >= datetime('now', '-30 minutes')
    GROUP BY ip HAVING c >= 10
  `);
  const stmtAlreadyBlocked = db.prepare(`
    SELECT 1 FROM audit_log
    WHERE action = 'agent:auto_block' AND target = ?
      AND created_at >= datetime('now', '-30 minutes')
  `);
  const stmtInsertBlock = db.prepare("INSERT INTO audit_log (action, target, ip) VALUES (?, ?, ?)");
  const stmtDeletes = db.prepare(`
    SELECT COUNT(*) as c FROM audit_log
    WHERE action = 'product_delete' AND created_at >= datetime('now', '-5 minutes')
  `);
  const stmtInsertAnomaly = db.prepare("INSERT INTO audit_log (action, target) VALUES (?, ?)");

  return new Agent({
    db, name: "security-scan", intervalMs: 5 * 60 * 1000,
    run() {
      const threats = stmtThreats.all() as { ip: string; c: number }[];
      db.transaction(() => {
        for (const t of threats) {
          if (!stmtAlreadyBlocked.get(t.ip)) {
            stmtInsertBlock.run("agent:auto_block", t.ip, "security-scan-agent");
            console.warn(`[SecurityAgent] Auto-blocked ${t.ip} (${t.c} fails/30min)`);
          }
        }
      })();

      const deletes = (stmtDeletes.get() as { c: number }).c;
      if (deletes >= 5) {
        stmtInsertAnomaly.run("agent:anomaly", `mass_delete:${deletes}`);
        console.warn(`[SecurityAgent] Mass delete anomaly: ${deletes} in 5 min`);
      }
    },
  });
}

function makeTrendCalcAgent(db: Db) {
  const stmtProducts = db.prepare("SELECT id FROM products WHERE is_active = 1");
  const stmtWeeks = db.prepare(`
    SELECT
      CAST((julianday('now') - julianday(created_at)) / 7 AS INTEGER) as weeks_ago,
      COUNT(*) as views
    FROM ar_views
    WHERE model_id = ? AND created_at >= datetime('now', '-28 days')
    GROUP BY weeks_ago
  `);
  const stmtUpdate = db.prepare("UPDATE products SET forecast_views_next_week = ? WHERE id = ?");

  return new Agent({
    db, name: "trend-calc", intervalMs: 60 * 60 * 1000,
    run() {
      catalogCache.delPrefix("cat:trending:");
      catalogCache.delPrefix("cat:similar:");

      const products = stmtProducts.all() as { id: number }[];
      let updated = 0;
      for (const p of products) {
        const weeks = stmtWeeks.all(p.id) as { weeks_ago: number; views: number }[];
        if (weeks.length < 2) continue;

        // x = weeks from oldest (0) to newest (3), predict x=4
        const pts = weeks.map(w => ({ x: 3 - w.weeks_ago, y: w.views }));
        const n = pts.length;
        const sumX  = pts.reduce((s, p) => s + p.x, 0);
        const sumY  = pts.reduce((s, p) => s + p.y, 0);
        const sumXY = pts.reduce((s, p) => s + p.x * p.y, 0);
        const sumX2 = pts.reduce((s, p) => s + p.x * p.x, 0);
        const denom = n * sumX2 - sumX * sumX;
        if (denom === 0) continue;
        const slope     = (n * sumXY - sumX * sumY) / denom;
        const intercept = (sumY - slope * sumX) / n;
        stmtUpdate.run(Math.max(0, Math.round(slope * 4 + intercept)), p.id);
        updated++;
      }

      if (updated > 0) console.log(`[TrendAgent] Updated forecasts for ${updated} products`);
    },
  });
}

function makeCacheWarmupAgent(db: Db) {
  const stmtTrending = db.prepare(`
    SELECT p.*, m.name as manufacturer_name, COUNT(av.id) as ar_views_7d
    FROM products p
    LEFT JOIN manufacturers m ON m.id = p.manufacturer_id
    LEFT JOIN ar_views av ON av.model_id = p.id
      AND av.created_at >= datetime('now', '-7 days')
    WHERE p.is_active = 1
    GROUP BY p.id
    ORDER BY ar_views_7d DESC, p.id DESC
    LIMIT 8
  `);
  const stmtAll = db.prepare(`
    SELECT p.*, m.name as manufacturer_name
    FROM products p
    LEFT JOIN manufacturers m ON m.id = p.manufacturer_id
    WHERE p.is_active = 1
    ORDER BY p.id DESC
    LIMIT 50
  `);

  return new Agent({
    db, name: "cache-warmup", intervalMs: 15 * 60 * 1000,
    run() {
      const trending = stmtTrending.all();
      catalogCache.set("cat:trending:8", trending);
      const all = stmtAll.all();
      catalogCache.set("cat:products::", all);
      console.log(`[CacheAgent] Warmed ${trending.length} trending + ${all.length} products`);
    },
  });
}

/** Weekly digest продавцам — retention. Раз в неделю шлёт каждому активному
 *  продавцу email с метриками за 7 дней + anti-churn совет. Дедуп через
 *  audit_log (action=seller_digest) — не шлём чаще раза в 6 дней одному. */
function makeSellerDigestAgent(db: Db) {
  // Активные продавцы с реальным email (не tg-…@telegram.local синтетика).
  const stmtSellers = db.prepare(`
    SELECT id, email, display_name FROM users
    WHERE role = 'seller' AND email NOT LIKE '%@telegram.local'
  `);
  const stmtViews = db.prepare(`
    SELECT count(*) as c FROM ar_views av JOIN products p ON p.id = av.model_id
    WHERE p.seller_id = ? AND av.created_at >= datetime('now','-7 days')
  `);
  const stmtViewsPrev = db.prepare(`
    SELECT count(*) as c FROM ar_views av JOIN products p ON p.id = av.model_id
    WHERE p.seller_id = ? AND av.created_at >= datetime('now','-14 days') AND av.created_at < datetime('now','-7 days')
  `);
  const stmtInq = db.prepare(`
    SELECT count(*) as c FROM inquiries WHERE seller_id = ? AND created_at >= datetime('now','-7 days')
  `);
  const stmtProducts = db.prepare(`SELECT count(*) as c FROM products WHERE seller_id = ? AND is_active = 1`);
  const stmtAlreadySent = db.prepare(`
    SELECT 1 FROM audit_log WHERE action = 'seller_digest' AND target = ?
      AND created_at >= datetime('now','-6 days')
  `);
  const stmtMarkSent = db.prepare(`INSERT INTO audit_log (action, target) VALUES ('seller_digest', ?)`);

  return new Agent({
    db, name: "seller-digest", intervalMs: 6 * 60 * 60 * 1000, // каждые 6ч проверяем, кому пора
    run() {
      if (!process.env.SMTP_HOST) return; // нет email-инфры — нечего слать
      const sellers = stmtSellers.all() as { id: number; email: string; display_name: string | null }[];
      for (const s of sellers) {
        if (stmtAlreadySent.get(String(s.id))) continue; // уже слали на этой неделе
        const views = (stmtViews.get(s.id) as { c: number }).c;
        const viewsPrev = (stmtViewsPrev.get(s.id) as { c: number }).c;
        const inquiries = (stmtInq.get(s.id) as { c: number }).c;
        const products = (stmtProducts.get(s.id) as { c: number }).c;
        // Не спамим тех, у кого ВООБЩЕ нет активности и нет товаров.
        if (products === 0 && views === 0) continue;
        const delta = viewsPrev > 0 ? Math.round(((views - viewsPrev) / viewsPrev) * 100) : (views > 0 ? 100 : 0);
        const name = s.display_name || s.email.split("@")[0];
        // Импорт динамический — email опционален, не тянем в hot-path.
        import("./email.js").then(({ sendSellerDigest }) => {
          sendSellerDigest(s.email, {
            sellerName: name, views, viewsDelta: delta, inquiries, products,
            tip: digestTip(views, inquiries, products),
          }).catch(() => {});
        }).catch(() => {});
        stmtMarkSent.run(String(s.id));
      }
    },
  });
}

/** Anti-churn совет — та же логика, что воронка на дашборде: реатрибуция
 *  низкой конверсии с AR на цену/описание/доставку. */
function digestTip(views: number, inquiries: number, products: number): string {
  if (products === 0) return "Добавьте первый товар — загрузите фото, и AI соберёт 3D-модель за минуту. Без товаров покупатели не увидят вас в каталоге.";
  if (views === 0) return "Товары есть, но их пока не смотрят. Поделитесь реферальными ссылками в соцсетях или добавьте QR-код в магазине — просмотры пойдут.";
  if (inquiries === 0) return "Хорошо: люди смотрят товар в AR. Но заявок нет — дело обычно НЕ в показе, а в цене, описании или условиях доставки. Проверьте их в карточках.";
  const rate = Math.round((inquiries / views) * 100);
  if (rate < 5) return `Конверсия в заявку ${rate}%. AR отрабатывает — товар активно смотрят. Узкое место дальше по воронке: сравните цену с конкурентами и дополните описание.`;
  return `Отличная конверсия ${rate}%! AR-просмотры превращаются в заявки. Чтобы расти — добавляйте больше товаров и шире распространяйте ссылки.`;
}

export function startAgents(db: Db): () => void {
  const cleanups = [
    makeSecurityScanAgent(db).start(),
    makeTrendCalcAgent(db).start(),
    makeCacheWarmupAgent(db).start(),
    makeSellerDigestAgent(db).start(),
    makeSubscriptionLifecycleAgent(db).start(),
    makeHealthMonitorAgent(db).start(),
    makeErrorReporterAgent(db).start(),
  ];
  console.log("✓ Background agents started: security-scan, trend-calc, cache-warmup, seller-digest, subscription-lifecycle, health-monitor, error-reporter");
  return () => cleanups.forEach(c => c());
}

/* ─── Subscription lifecycle agent ──────────────────────────────────────
   Раз в час проверяет users.plan_ends_at. Если истёк — downgrade на free +
   Telegram-нотификация продавцу и владельцу. НЕ удаляет аккаунт: товары
   сохраняются (soft-block), seller может реактивировать в любой момент.
*/
function makeSubscriptionLifecycleAgent(db: Db) {
  const findExpired = db.prepare(`
    SELECT id, email, telegram_username
    FROM users
    WHERE plan = 'pro' AND plan_ends_at IS NOT NULL AND plan_ends_at < datetime('now')
  `);
  // Предупреждение за 3 дня: продавцу мягкий nudge (он же видит кнопку
  // «Продлить» в кабинете), founder'у — heads-up. Защита от спама: один
  // alert на seller в окне (нет «remind_at» — берём audit как маркер).
  const findExpiringSoon = db.prepare(`
    SELECT u.id, u.email
    FROM users u
    WHERE u.plan = 'pro' AND u.plan_ends_at IS NOT NULL
      AND u.plan_ends_at >= datetime('now') AND u.plan_ends_at < datetime('now', '+3 days')
      AND NOT EXISTS (
        SELECT 1 FROM audit_log a WHERE a.user_id = u.id AND a.action = 'subscription_expiry_warned'
          AND a.created_at >= datetime('now', '-7 days')
      )
  `);
  const expireOne = db.prepare(`
    UPDATE users SET plan = 'free' WHERE id = ?
  `);
  const auditLog = db.prepare(
    "INSERT INTO audit_log (user_id, action, target) VALUES (?, ?, ?)",
  );

  return new Agent({
    db, name: "subscription-lifecycle", intervalMs: 60 * 60 * 1000, // каждый час
    run: () => {
      const expired = findExpired.all() as { id: number; email: string; telegram_username: string | null }[];
      for (const u of expired) {
        expireOne.run(u.id);
        try { auditLog.run(u.id, "subscription_expired", u.email); } catch { /* legacy schema */ }
      }
      if (expired.length > 0) void notifyExpiredSubscriptions(expired);

      const soon = findExpiringSoon.all() as { id: number; email: string }[];
      for (const u of soon) {
        try { auditLog.run(u.id, "subscription_expiry_warned", u.email); } catch { /* legacy */ }
      }
      if (soon.length > 0) void notifyExpiringSoon(soon);
    },
  });
}

async function notifyExpiredSubscriptions(
  users: { id: number; email: string; telegram_username: string | null }[],
): Promise<void> {
  if (users.length === 0) return;
  try {
    const { sendTelegram, founderChatId } = await import("./telegram.js");
    const chat = founderChatId();
    if (chat) {
      const lines = users.map(u => `• ${u.email}${u.telegram_username ? ` (@${u.telegram_username})` : ""}`).join("\n");
      await sendTelegram(chat,
        `<b>Подписки истекли · downgrade на free</b>\n\n${lines}\n\n` +
        `Товары сохранены, продавцы получили soft-block (AR недоступен).`);
    }
  } catch (e) { console.error("[subscription-lifecycle] notify failed:", (e as Error).message); }
}

async function notifyExpiringSoon(users: { id: number; email: string }[]): Promise<void> {
  if (users.length === 0) return;
  try {
    const { sendTelegram, founderChatId } = await import("./telegram.js");
    const chat = founderChatId();
    if (!chat) return;
    const lines = users.map(u => `• ${u.email} (id ${u.id})`).join("\n");
    await sendTelegram(chat,
      `⏰ <b>Подписки истекают в ближайшие 3 дня</b>\n\n${lines}\n\n` +
      `Когда продавец нажмёт «Продлить» в кабинете — придёт сообщение с кнопкой «✅ Продлить на 30 дней».`);
  } catch (e) { console.error("[subscription-lifecycle] warn failed:", (e as Error).message); }
}

/* ─── Health monitor agent ──────────────────────────────────────────────
   Раз в 5 минут проверяет жизненные показатели сервиса. При деградации —
   Telegram-алерт в founder-chat. Дешёвый guardrail на pre-launch:
   ловит «тихие» сбои (БД залочена, диск переполнен, etc.) до клиентского крика.
*/
function makeHealthMonitorAgent(db: Db) {
  // Анти-спам: одна и та же тревога не повторяется чаще раза в 30 мин.
  const lastAlert = new Map<string, number>();
  const ALERT_COOLDOWN_MS = 30 * 60 * 1000;

  async function alert(key: string, text: string): Promise<void> {
    const now = Date.now();
    if ((lastAlert.get(key) ?? 0) > now - ALERT_COOLDOWN_MS) return;
    lastAlert.set(key, now);
    try {
      const { sendTelegram, founderChatId } = await import("./telegram.js");
      const chat = founderChatId();
      if (chat) await sendTelegram(chat, `🩺 <b>health-monitor</b>\n${text}`);
    } catch (e) { console.error("[health-monitor] alert failed:", (e as Error).message); }
  }

  return new Agent({
    db, name: "health-monitor", intervalMs: 5 * 60 * 1000,
    run: () => {
      // 1) DB read-test: должен отвечать <100 мс.
      try {
        const t0 = Date.now();
        db.prepare("SELECT 1").get();
        const ms = Date.now() - t0;
        if (ms > 500) void alert("db-slow", `DB ping ${ms}мс (>500мс).`);
      } catch (e) {
        void alert("db-error", `DB read failed: ${(e as Error).message}`);
      }
      // 2) Свободное место на диске (через fs.statfs если доступно).
      void checkDisk(alert);
      // 3) Аномальные ошибки в audit_log за последние 5 мин.
      try {
        const errs = db.prepare(`
          SELECT COUNT(*) as c FROM audit_log
          WHERE created_at >= datetime('now','-5 minutes') AND action LIKE '%fail%'
        `).get() as { c: number };
        if (errs.c >= 50) void alert("error-spike", `${errs.c} ошибок за 5 минут (anomaly).`);
      } catch { /* legacy */ }
    },
  });
}

/* ─── Error reporter agent ──────────────────────────────────────────────
   Раз в 5 минут читает in-memory шину серверных ошибок (lib/error-sink),
   группирует по ключу и шлёт дайджест в Telegram founder'у. Закрывает
   gap «сервис что-то сломал, founder увидел только когда покупатель
   позвонил». Все 500-ки + явные recordError() из routes попадают сюда.

   Анти-спам: всё, что не повторилось ≥1 раза в окне — НЕ шлём (это
   единичные клики botов / сетевые мерцания, не worth founder's attention).
   Серьёзные ошибки (≥3 раз) → шлём всегда.
*/
function makeErrorReporterAgent(db: Db) {
  void db;
  return new Agent({
    db, name: "error-reporter", intervalMs: 5 * 60 * 1000,
    run: async () => {
      const { drainErrors } = await import("./error-sink.js");
      const errors = drainErrors();
      if (errors.length === 0) return;

      // Фильтр шума: единичные ошибки игнорируем, кроме критичных ключей.
      const CRITICAL = /payment|webhook|db-/i;
      const meaningful = errors.filter(e => e.count >= 2 || CRITICAL.test(e.key));
      if (meaningful.length === 0) return;

      const { sendTelegram, founderChatId } = await import("./telegram.js");
      const chat = founderChatId();
      if (!chat) return;

      const lines = meaningful.slice(0, 10).map(e => {
        const ctx = e.context ? ` · ${Object.entries(e.context).map(([k, v]) => `${k}=${String(v).slice(0, 60)}`).join(" ")}` : "";
        const msg = e.lastMessage.length > 200 ? `${e.lastMessage.slice(0, 200)}…` : e.lastMessage;
        return `<b>${escapeTg(e.key)}</b> · ×${e.count}${ctx}\n<code>${escapeTg(msg)}</code>`;
      });
      const total = meaningful.reduce((s, e) => s + e.count, 0);
      const header = `🚨 <b>Сводка ошибок · ${total} за 5 мин</b>`;
      const tail = errors.length > meaningful.length
        ? `\n\n+${errors.length - meaningful.length} единичных пропущено (фильтр шума)`
        : "";
      try {
        await sendTelegram(chat, [header, "", ...lines].join("\n\n") + tail);
      } catch (e) {
        console.error("[error-reporter] send failed:", (e as Error).message);
      }
    },
  });
}

function escapeTg(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

async function checkDisk(alert: (k: string, t: string) => Promise<void>): Promise<void> {
  try {
    const fsPromises = await import("fs/promises");
    const s = await (fsPromises as unknown as { statfs?: (p: string) => Promise<{ bsize: number; bavail: number; blocks: number }> }).statfs?.(".");
    if (!s) return;
    const freeGb = (s.bsize * s.bavail) / 1e9;
    const totalGb = (s.bsize * s.blocks) / 1e9;
    const freePct = (freeGb / totalGb) * 100;
    if (freePct < 10) void alert("disk-low", `Свободно ${freeGb.toFixed(1)}ГБ из ${totalGb.toFixed(1)}ГБ (${freePct.toFixed(0)}%).`);
  } catch { /* statfs unavailable on this Node */ }
}
