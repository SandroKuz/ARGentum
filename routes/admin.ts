import { Router } from "express";
import type { RouteDeps, AuthRequest } from "./_types.js";

const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent";

export function adminRouter({ db, requireAdmin, parseId, dbCount, GEMINI_API_KEY }: RouteDeps) {
  const router = Router();

  // GET /api/admin/products
  router.get("/products", requireAdmin, (_req, res) => {
    const rows = db.prepare(`
      SELECT p.*, u.email as seller_email
      FROM products p LEFT JOIN users u ON u.id = p.seller_id
      ORDER BY p.created_at DESC
    `).all();
    res.json({ products: rows });
  });

  // POST /api/admin/products/:id/toggle
  router.post("/products/:id/toggle", requireAdmin, (req: AuthRequest, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid product id" });
    if (!db.prepare("SELECT id FROM products WHERE id = ?").get(id)) {
      return res.status(404).json({ error: "Product not found" });
    }
    const is_active = req.body.is_active ? 1 : 0;
    db.prepare("UPDATE products SET is_active = ? WHERE id = ?").run(is_active, id);
    res.json({ ok: true });
  });

  // GET /api/admin/stats
  router.get("/stats", requireAdmin, (_req, res) => {
    res.json({
      total_products:  dbCount("SELECT count(*) as c FROM products"),
      active_products: dbCount("SELECT count(*) as c FROM products WHERE is_active=1"),
      total_users:     dbCount("SELECT count(*) as c FROM users"),
      sellers:         dbCount("SELECT count(*) as c FROM users WHERE role='seller'"),
      ar_views_today:  dbCount("SELECT count(*) as c FROM ar_views WHERE date(created_at) = date('now')"),
      reviews_total:   dbCount("SELECT count(*) as c FROM reviews"),
    });
  });

  // GET /api/admin/audit?action=&limit=100
  router.get("/audit", requireAdmin, (req, res) => {
    const action = typeof req.query.action === "string" ? req.query.action : null;
    const limit  = Math.min(500, Number(req.query.limit) || 100);
    const rows = action
      ? db.prepare("SELECT * FROM audit_log WHERE action = ? ORDER BY created_at DESC LIMIT ?").all(action, limit)
      : db.prepare("SELECT * FROM audit_log ORDER BY created_at DESC LIMIT ?").all(limit);
    res.json(rows);
  });

  // GET /api/admin/ar-scout — stored AR market insights
  router.get("/ar-scout", requireAdmin, (_req, res) => {
    const rows = db.prepare(
      "SELECT * FROM ar_insights ORDER BY priority ASC, created_at DESC LIMIT 50"
    ).all();
    res.json(rows);
  });

  // POST /api/admin/ar-scout/run — trigger Gemini AR market analysis
  router.post("/ar-scout/run", requireAdmin, async (_req: AuthRequest, res) => {
    if (!GEMINI_API_KEY) {
      const seed = [
        { insight_type: "improvement", title: "Instant AR без установки приложения", description: "IKEA Place и Wayfair используют WebXR — нужен более заметный CTA «Открыть в AR» прямо на карточке товара в каталоге.", priority: "high", source_app: "IKEA Place / Wayfair" },
        { insight_type: "improvement", title: "AI размерный помощник", description: "Houzz AR показывает, помещается ли мебель по замерам комнаты. Добавить шаг 'замерь стену' перед AR с AI-определением размеров.", priority: "high", source_app: "Houzz" },
        { insight_type: "improvement", title: "Видео-AR экспорт для соцсетей", description: "Amazon Room Decorator — запись видео с расставленной мебелью. Добавить кнопку записи экрана + прямой шеринг в Telegram.", priority: "medium", source_app: "Amazon Room Decorator" },
        { insight_type: "improvement", title: "Мультипредметное AR (AR-корзина)", description: "IKEA Place позволяет расставить несколько предметов. Добавить 'AR-корзину' для планировки целой комнаты.", priority: "medium", source_app: "IKEA Place" },
        { insight_type: "improvement", title: "Реалистичное освещение (light estimation)", description: "Apple RealityKit рендерит тени по реальному свету комнаты. model-viewer поддерживает это — включить environment-image автоматически.", priority: "low", source_app: "Apple Reality Composer" },
        { insight_type: "trend", title: "USDZ для Apple Vision Pro", description: "Vision Pro — новый класс устройств для AR-шоппинга. Подготовить USDZ-экспорт для всех GLB моделей — будущий стандарт Apple.", priority: "low", source_app: "Apple Vision Pro" },
        { insight_type: "trend", title: "Social AR шеринг", description: "Pinterest Lens использует AR скриншоты как нативный контент. Скриншот с watermark уже есть — добавить прямой шеринг в ВКонтакте/Telegram.", priority: "medium", source_app: "Pinterest Lens" },
      ];
      const insert = db.prepare("INSERT INTO ar_insights (insight_type, title, description, priority, source_app) VALUES (?, ?, ?, ?, ?)");
      db.transaction(() => {
        db.prepare("DELETE FROM ar_insights").run();
        for (const s of seed) insert.run(s.insight_type, s.title, s.description, s.priority, s.source_app);
      })();
      return res.json({ ok: true, source: "seed", count: seed.length });
    }

    const prompt = `Ты аналитик рынка AR (дополненная реальность) для e-commerce. Проанализируй 7 лучших мировых AR-приложений для мебели и интерьера: IKEA Place, Wayfair, Amazon Room Decorator, Houzz, Pinterest Lens, Apple RealityKit, Google ARCore Shopping.

Для каждого выяви ключевые функции, которых нет в типичном white-label AR-сервисе для продавцов мебели в Беларуси/СНГ.

Верни JSON массив из 7 объектов (без markdown, только JSON):
[
  {
    "insight_type": "improvement",
    "title": "Краткое название (до 50 символов)",
    "description": "Описание и рекомендация (до 200 символов)",
    "priority": "high",
    "source_app": "Название приложения"
  }
]`;

    try {
      const r = await fetch(`${GEMINI_URL}?key=${GEMINI_API_KEY}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.7, maxOutputTokens: 1024 },
        }),
        signal: AbortSignal.timeout(15000),
      });
      if (!r.ok) throw new Error(`Gemini ${r.status}`);
      const data = await r.json() as { candidates: { content: { parts: { text: string }[] } }[] };
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
      const match = text.match(/\[[\s\S]*\]/);
      if (!match) throw new Error("No JSON array in Gemini response");
      const insights = JSON.parse(match[0]) as { insight_type: string; title: string; description: string; priority: string; source_app: string }[];

      const insert = db.prepare("INSERT INTO ar_insights (insight_type, title, description, priority, source_app) VALUES (?, ?, ?, ?, ?)");
      db.transaction(() => {
        db.prepare("DELETE FROM ar_insights").run();
        for (const ins of insights) {
          const type = ["improvement","trend","warning"].includes(ins.insight_type) ? ins.insight_type : "improvement";
          const prio = ["high","medium","low"].includes(ins.priority) ? ins.priority : "medium";
          insert.run(type, String(ins.title).slice(0,100), String(ins.description).slice(0,300), prio, String(ins.source_app).slice(0,80));
        }
      })();
      res.json({ ok: true, source: "gemini", count: insights.length });
    } catch (e) {
      res.status(502).json({ error: (e as Error).message });
    }
  });

  // GET /api/admin/security — threat summary: blocked IPs, login fail clusters
  router.get("/security", requireAdmin, (_req, res) => {
    const blockedIps = db.prepare(`
      SELECT target as ip, COUNT(*) as block_count, MAX(created_at) as last_seen
      FROM audit_log
      WHERE action = 'ip_blocked'
        AND created_at >= datetime('now', '-24 hours')
      GROUP BY target
      ORDER BY block_count DESC
      LIMIT 20
    `).all() as { ip: string; block_count: number; last_seen: string }[];

    const failClusters = db.prepare(`
      SELECT ip, COUNT(*) as fail_count, MAX(created_at) as last_seen
      FROM audit_log
      WHERE action = 'login_fail'
        AND created_at >= datetime('now', '-1 hour')
        AND ip IS NOT NULL
      GROUP BY ip
      HAVING fail_count >= 3
      ORDER BY fail_count DESC
      LIMIT 20
    `).all() as { ip: string; fail_count: number; last_seen: string }[];

    const totalFails24h = (db.prepare(`
      SELECT COUNT(*) as c FROM audit_log
      WHERE action = 'login_fail' AND created_at >= datetime('now', '-24 hours')
    `).get() as { c: number }).c;

    const totalBlocks24h = (db.prepare(`
      SELECT COUNT(*) as c FROM audit_log
      WHERE action = 'ip_blocked' AND created_at >= datetime('now', '-24 hours')
    `).get() as { c: number }).c;

    res.json({ blocked_ips: blockedIps, fail_clusters: failClusters, total_fails_24h: totalFails24h, total_blocks_24h: totalBlocks24h });
  });

  // GET /api/admin/cache-stats — LRU cache diagnostics
  router.get("/cache-stats", requireAdmin, (_req, res) => {
    const { catalogCache, feedCache } = require("../lib/cache.js") as typeof import("../lib/cache.js");
    res.json({
      catalog: catalogCache.stats(),
      feed: feedCache.stats(),
    });
  });

  return router;
}
