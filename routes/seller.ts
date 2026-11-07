import { hasPermission } from "../lib/staff.js";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { createHmac } from "crypto";
import { randomUUID, randomBytes } from "crypto";
import { writeFile, mkdir, readFile, rm } from "fs/promises";
import { existsSync } from "fs";
import path from "path";
import type { RouteDeps, AuthRequest } from "./_types.js";
import { slugifyAscii } from "../lib/slug.js";
import { watermarkGlb } from "../lib/watermark-glb.js";
import { normalizeGlb } from "../lib/normalize-glb.js";
import { validate, schemas } from "../lib/validate.js";
import { catalogCache } from "../lib/cache.js";
import { VALID_CATEGORIES } from "../src/lib/categories.js";
import { sendSellerNewProduct } from "../lib/email.js";
import { pushToUser, type PushPayload } from "./push.js";
import { notifyNewProduct } from "../lib/telegram.js";
import multer from "multer";

// ── Upload готового GLB файла (фабрики с собственными 3D-моделями) ─────
// Хранение в памяти (multer memoryStorage) — после валидации magic-bytes
// записываем в public/models/<slug>.glb. Лимит 30 MB покрывает 99%
// мебельных GLB (текстуры baseColor/normal/roughness × 2K = ~15-25 MB).
const glbUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 64 * 1024 * 1024 }, // 64 MB — реальные GLB интерьерных моделей доходят до 50МБ
  fileFilter: (_req, file, cb) => {
    if (file.fieldname === "thumbnail") {
      const okThumb = /\.(jpe?g|png|webp)$/i.test(file.originalname);
      return okThumb ? cb(null, true) : cb(new Error("Фото только jpg/png/webp"));
    }
    const ok = file.originalname.toLowerCase().endsWith(".glb")
            || file.originalname.toLowerCase().endsWith(".gltf");
    if (!ok) return cb(new Error("Принимаются только .glb и .gltf файлы"));
    cb(null, true);
  },
});

/** Отдельный загрузчик для замены фото у существующего товара (только image).
 *  glbUpload отклонял jpg в поле 'file' (ждал .glb) → «Не удалось загрузить
 *  фото». Этот принимает любой image в любом поле, лимит 10 МБ. */
const photoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB — обычные фото товаров
  fileFilter: (_req, file, cb) => {
    if (/\.(jpe?g|png|webp)$/i.test(file.originalname)) cb(null, true);
    else cb(new Error("Только jpg / png / webp"));
  },
});

/** Проверка magic-bytes для binary glTF (.glb): первые 4 байта = 'glTF'.
 *  Защита от подделки расширения (злоумышленник переименовал .exe в .glb). */
function isValidGlb(buf: Buffer): boolean {
  if (buf.length < 12) return false;
  return buf[0] === 0x67 && buf[1] === 0x6C && buf[2] === 0x54 && buf[3] === 0x46;
}
/** .gltf — текстовый JSON. Минимальная валидация — парсится как JSON и
 *  содержит обязательное поле `asset.version`. */
function isValidGltf(buf: Buffer): boolean {
  try {
    const j = JSON.parse(buf.toString("utf8"));
    return j && typeof j === "object" && j.asset && typeof j.asset.version === "string";
  } catch { return false; }
}

const RL_DISABLED = process.env.DISABLE_RATE_LIMIT === "1";
const noopLimiter: import("express").RequestHandler = (_req, _res, next) => next();
// Cap product creation: 50/hour/seller — protects Meshy 3D queue + disk I/O from spam.
const createProductLimiter = RL_DISABLED ? noopLimiter : rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 50,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many products created. Try again in an hour." },
});

// «Фасад → 3D»: генерация дешёвая (~0.2 с), но это CPU (sharp) — 60/час на продавца.
const facadeLimiter = RL_DISABLED ? noopLimiter : rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Слишком много попыток. Попробуйте через час." },
});

const MESHY_API = "https://api.meshy.ai/openapi/v2";

export function sellerRouter({ db, stmts, authenticate, parseId, MESHY_API_KEY, JWT_SECRET }: RouteDeps) {
  const router = Router();

  // Seller-only guard
  function requireSeller(req: AuthRequest, res: import("express").Response, next: import("express").NextFunction) {
    if (req.user?.role !== "seller" && req.user?.role !== "admin") {
      return res.status(403).json({ error: "Forbidden" });
    }
    next();
  }

  // ── Заявки в Telegram ────────────────────────────────────────────────
  // GET  /api/seller/telegram       → { linked, username, bot }
  // POST /api/seller/telegram/link  → { url: t.me/<bot>?start=link_TOKEN } (15 мин)
  // POST /api/seller/telegram/unlink
  // Сам /start link_TOKEN обрабатывает routes/telegram.ts.
  const tgLinkLimiter = RL_DISABLED ? noopLimiter : rateLimit({ windowMs: 15 * 60 * 1000, max: 10, standardHeaders: true, legacyHeaders: false });
  router.get("/telegram", authenticate, requireSeller, (req: AuthRequest, res) => {
    const row = db.prepare("SELECT telegram_id, telegram_username FROM users WHERE id = ?")
      .get(req.user!.id) as { telegram_id: number | null; telegram_username: string | null } | undefined;
    res.json({
      linked: !!row?.telegram_id,
      username: row?.telegram_username ?? null,
      bot: !!process.env.TELEGRAM_BOT_TOKEN && !!process.env.VITE_TG_BOT_USERNAME,
    });
  });
  router.post("/telegram/link", tgLinkLimiter, authenticate, requireSeller, (req: AuthRequest, res) => {
    const bot = process.env.VITE_TG_BOT_USERNAME;
    if (!bot || !process.env.TELEGRAM_BOT_TOKEN) return res.status(503).json({ error: "Telegram-бот не настроен" });
    const token = randomBytes(16).toString("hex");
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    db.prepare("DELETE FROM telegram_link_tokens WHERE user_id = ? OR expires_at < ?").run(req.user!.id, new Date().toISOString());
    db.prepare("INSERT INTO telegram_link_tokens (token, user_id, expires_at) VALUES (?, ?, ?)").run(token, req.user!.id, expiresAt);
    res.json({ url: `https://t.me/${bot}?start=link_${token}` });
  });
  router.post("/telegram/unlink", tgLinkLimiter, authenticate, requireSeller, (req: AuthRequest, res) => {
    // Аккаунт, созданный через Telegram (tg-…@telegram.local), отвязать нельзя —
    // это его единственный способ входа.
    const u = db.prepare("SELECT email FROM users WHERE id = ?").get(req.user!.id) as { email: string } | undefined;
    if (u?.email?.endsWith("@telegram.local")) return res.status(409).json({ error: "Вход в этот аккаунт — через Telegram, отвязать нельзя" });
    db.prepare("UPDATE users SET telegram_id = NULL, telegram_username = NULL WHERE id = ?").run(req.user!.id);
    res.json({ ok: true });
  });

  // GET /api/seller/stats — real analytics for dashboard
  router.get("/stats", authenticate, requireSeller, (req: AuthRequest, res) => {
    const sellerId = req.user!.id;
    const totalProducts = (db.prepare(
      "SELECT count(*) as c FROM products WHERE seller_id = ? AND is_active = 1"
    ).get(sellerId) as { c: number }).c;
    const productsWithModel = (db.prepare(
      "SELECT count(*) as c FROM products WHERE seller_id = ? AND is_active = 1 AND model_url IS NOT NULL"
    ).get(sellerId) as { c: number }).c;
    const arViewsTotal = (db.prepare(
      "SELECT count(*) as c FROM ar_views av JOIN products p ON p.id = av.model_id WHERE p.seller_id = ?"
    ).get(sellerId) as { c: number }).c;
    const arViewsWeek = (db.prepare(
      "SELECT count(*) as c FROM ar_views av JOIN products p ON p.id = av.model_id WHERE p.seller_id = ? AND av.created_at >= datetime('now', '-7 days')"
    ).get(sellerId) as { c: number }).c;
    const arViewsPrevWeek = (db.prepare(
      "SELECT count(*) as c FROM ar_views av JOIN products p ON p.id = av.model_id WHERE p.seller_id = ? AND av.created_at >= datetime('now', '-14 days') AND av.created_at < datetime('now', '-7 days')"
    ).get(sellerId) as { c: number }).c;
    const weekChange = arViewsPrevWeek > 0
      ? Math.round(((arViewsWeek - arViewsPrevWeek) / arViewsPrevWeek) * 100)
      : arViewsWeek > 0 ? 100 : 0;

    // Воронка конверсии: AR-просмотр → заявка («Купить») → продажа.
    // inquiries_total — клики «Купить»/контакт; converted — отмеченные
    // продавцом как закрытая сделка (покупка офлайн, авто-трекинг невозможен).
    const inquiriesTotal = (db.prepare(
      "SELECT count(*) as c FROM inquiries WHERE seller_id = ?"
    ).get(sellerId) as { c: number }).c;
    const converted = (db.prepare(
      "SELECT count(*) as c FROM inquiries WHERE seller_id = ? AND converted = 1"
    ).get(sellerId) as { c: number }).c;

    res.json({
      total_products: totalProducts,
      products_with_model: productsWithModel,
      ar_views_total: arViewsTotal,
      ar_views_week: arViewsWeek,
      ar_views_week_change: weekChange,
      inquiries_total: inquiriesTotal,
      converted_total: converted,
    });
  });

  // GET /api/seller/forecast — AR view predictions for seller's products (linear regression)
  router.get("/forecast", authenticate, requireSeller, (req: AuthRequest, res) => {
    const sellerId = req.user!.id;
    const rows = db.prepare(`
      SELECT p.id, p.name, p.thumbnail_url, p.forecast_views_next_week,
             COALESCE(SUM(CASE WHEN av.created_at >= datetime('now', '-7 days') THEN 1 ELSE 0 END), 0) AS views_this_week
      FROM products p
      LEFT JOIN ar_views av ON av.model_id = p.id
      WHERE p.seller_id = ? AND p.is_active = 1
      GROUP BY p.id
      ORDER BY p.forecast_views_next_week DESC
      LIMIT 5
    `).all(sellerId) as {
      id: number; name: string; thumbnail_url: string | null;
      forecast_views_next_week: number; views_this_week: number;
    }[];
    res.json(rows);
  });

  // GET /api/seller/trending — seller's products ranked by AR view growth this week
  router.get("/trending", authenticate, requireSeller, (req: AuthRequest, res) => {
    const sellerId = req.user!.id;
    const rows = db.prepare(`
      SELECT
        p.id, p.name, p.thumbnail_url,
        COALESCE(SUM(CASE WHEN av.created_at >= datetime('now', '-7 days') THEN 1 ELSE 0 END), 0) AS views_this_week,
        COALESCE(SUM(CASE WHEN av.created_at >= datetime('now', '-14 days')
                           AND av.created_at < datetime('now', '-7 days') THEN 1 ELSE 0 END), 0) AS views_prev_week
      FROM products p
      LEFT JOIN ar_views av ON av.model_id = p.id
      WHERE p.seller_id = ? AND p.is_active = 1
      GROUP BY p.id
      HAVING views_this_week > 0 OR views_prev_week > 0
      ORDER BY views_this_week DESC
      LIMIT 5
    `).all(sellerId) as { id: number; name: string; thumbnail_url: string | null; views_this_week: number; views_prev_week: number }[];

    const result = rows.map(r => ({
      ...r,
      growth: r.views_prev_week > 0
        ? Math.round(((r.views_this_week - r.views_prev_week) / r.views_prev_week) * 100)
        : r.views_this_week > 0 ? 100 : 0,
    }));
    res.json(result);
  });

  // GET /api/seller/api-key
  router.get("/api-key", authenticate, requireSeller, (req: AuthRequest, res) => {
    const key = "dsar_live_" + createHmac("sha256", JWT_SECRET)
      .update(String(req.user!.id))
      .digest("hex")
      .slice(0, 24);
    res.json({ api_key: key });
  });

  // GET /api/seller/capabilities — что включено на сервере (без раскрытия ключей).
  router.get("/capabilities", authenticate, requireSeller, (_req, res) => {
    res.json({ photo_to_3d: !!MESHY_API_KEY });
  });

  // POST /api/seller/facade-3d — фото фасада + Ш×В×Г → GLB (model/gltf-binary).
  // Ничего не сохраняет: это превью. Публикация — обычный /upload-glb с этим
  // GLB, поэтому весь проверенный пайплайн (normalize, масштаб, БД) общий.
  router.post("/facade-3d", authenticate, requireSeller, facadeLimiter, photoUpload.single("photo"), async (req: AuthRequest, res) => {
    const photo = req.file;
    if (!photo) return res.status(400).json({ error: "Добавьте фото фасада" });
    const num = (v: unknown, min: number, max: number) => {
      const n = parseInt(String(v ?? ""), 10);
      return Number.isFinite(n) && n >= min && n <= max ? n : null;
    };
    const width_mm = num(req.body?.width_mm, 50, 5000);
    const height_mm = num(req.body?.height_mm, 50, 5000);
    const depth_mm = num(req.body?.depth_mm, 5, 500);
    if (!width_mm || !height_mm || !depth_mm) {
      return res.status(400).json({ error: "Укажите размеры: ширина и высота 50–5000 мм, глубина 5–500 мм" });
    }
    try {
      const { buildFlatGlb } = await import("../lib/flat-glb.js");
      const { glb, trimmed, aspect } = await buildFlatGlb(photo.buffer, { width_mm, height_mm, depth_mm });
      res.setHeader("Content-Type", "model/gltf-binary");
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("X-Facade-Trimmed", trimmed ? "1" : "0");
      res.setHeader("X-Facade-Aspect", aspect.toFixed(4));
      res.send(Buffer.from(glb));
    } catch (e) {
      console.warn(`[facade-3d] failed: ${(e as Error).message}`);
      res.status(400).json({ error: "Не удалось прочитать фото. Попробуйте другой снимок (jpg/png)." });
    }
  });

  // POST /api/seller/generate-3d
  router.post("/generate-3d", authenticate, requireSeller, async (req: AuthRequest, res) => {
    if (!MESHY_API_KEY) return res.status(503).json({ error: "3D generation not configured" });
    const { image_url } = req.body;
    if (!image_url || typeof image_url !== "string") return res.status(400).json({ error: "image_url required" });

    // Публичный https URL ИЛИ base64 data URI фото (так шлёт AddProductPage —
    // FileReader.readAsDataURL). Meshy принимает оба варианта (docs.meshy.ai:
    // JPG/PNG/WebP ≤ 20 МБ); тело запроса этого роута ограничено 10 МБ.
    // Раньше разрешался только https → режим «фото → 3D» падал ВСЕГДА.
    const isDataImage = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image_url);
    if (!isDataImage) {
      let parsedImgUrl: URL;
      try { parsedImgUrl = new URL(image_url); } catch { return res.status(400).json({ error: "Некорректная ссылка на фото" }); }
      if (parsedImgUrl.protocol !== "https:") return res.status(400).json({ error: "Фото: нужна https-ссылка или загруженный файл JPG/PNG/WebP" });
    }

    try {
      const r = await fetch(`${MESHY_API}/image-to-3d`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${MESHY_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ image_url, enable_pbr: true, should_remesh: true }),
      });
      const data = await r.json().catch(() => ({})) as { result?: string; message?: string };
      // Раньше ответ Meshy не проверялся: при ошибке (неверный ключ, кончились
      // кредиты, плохое фото) клиент получал 200 и пустой task_id и бесконечно
      // «ждал» модель. Теперь — понятная ошибка.
      if (!r.ok || !data.result) {
        console.error(`[generate-3d] Meshy ${r.status}: ${data.message ?? "no task id"}`);
        return res.status(502).json({ error: r.status === 401 || r.status === 402
          ? "Сервис 3D временно недоступен — загрузите готовый GLB или попробуйте позже"
          : "Не удалось создать 3D по этому фото — попробуйте другое фото (JPG/PNG, предмет целиком)" });
      }
      res.json({ task_id: data.result });
    } catch {
      res.status(502).json({ error: "Сервис 3D недоступен — попробуйте позже" });
    }
  });

  // GET /api/seller/generate-3d/:task_id
  router.get("/generate-3d/:task_id", authenticate, requireSeller, async (req: AuthRequest, res) => {
    // Path traversal guard runs BEFORE API key check
    const taskId = req.params.task_id;
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(taskId)) {
      return res.status(400).json({ error: "Invalid task_id" });
    }

    if (!MESHY_API_KEY) return res.status(503).json({ error: "3D generation not configured" });

    try {
      const r = await fetch(`${MESHY_API}/image-to-3d/${taskId}`, {
        headers: { "Authorization": `Bearer ${MESHY_API_KEY}` },
      });
      const data = await r.json() as { status: string; model_urls?: { glb: string } };
      res.json({ status: data.status, model_url: data.model_urls?.glb || null });
    } catch {
      res.status(502).json({ error: "Meshy API unavailable" });
    }
  });

  // POST /api/seller/products  — create product after 3D generation
  router.post("/products", createProductLimiter, authenticate, requireSeller, validate(schemas.createProduct), async (req: AuthRequest, res) => {
    const { name, price, category, model_url, thumbnail_url, width_mm, height_mm, depth_mm, manufacturer } = req.body;
    if (!name || typeof name !== "string") return res.status(400).json({ error: "name required" });
    if (!model_url || typeof model_url !== "string") return res.status(400).json({ error: "model_url required" });

    // model_url must be a relative path OR a public https URL (never javascript:, file://, etc.)
    const isRelative = model_url.startsWith("/");
    const isHttps    = model_url.startsWith("https://");
    if (!isRelative && !isHttps) return res.status(400).json({ error: "model_url must be https:// or a relative path" });

    // price=0 допустим: ARdesign — витрина-примерочная, цена договорная.
    const priceNum = Number(price);
    if (!Number.isFinite(priceNum) || priceNum < 0) return res.status(400).json({ error: "price must be >= 0" });

    const cat = VALID_CATEGORIES.has(category) ? category : "furniture";

    // Производитель (опц.) — auto-создаём запись, как в upload-glb.
    const mfrName = String((manufacturer ?? "")).trim().slice(0, 80);
    let manufacturerId: number | null = null;
    if (mfrName) {
      const mfrSlug = slugifyAscii(mfrName, 50, "brand");
      const existing = db.prepare("SELECT id FROM manufacturers WHERE slug = ?").get(mfrSlug) as { id: number } | undefined;
      manufacturerId = existing
        ? existing.id
        : Number(db.prepare("INSERT INTO manufacturers (name, slug) VALUES (?, ?)").run(mfrName, mfrSlug).lastInsertRowid);
    }

    const result = db.prepare(`
      INSERT INTO products (name, price, category, manufacturer_id, model_url, thumbnail_url,
        width_mm, height_mm, depth_mm, seller_id, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `).run(
      name.trim(),
      priceNum,
      cat,
      manufacturerId,
      model_url,
      thumbnail_url || null,
      Number(width_mm) || 2000,
      Number(height_mm) || 900,
      Number(depth_mm) || 80,
      req.user!.id,
    );

    const productId = Number(result.lastInsertRowid);
    res.json({ id: productId });

    // Non-blocking: email + Telegram + push notification to the seller
    const productName = name.trim();
    // WebSocket-броадкаст подписанным вкладкам (см. useLiveCatalog) — новый
    // товар появляется в каталоге у всех открытых страниц без F5.
    const broadcast = req.app.locals.broadcast as ((e: { type: string; [k: string]: unknown }) => void) | undefined;
    broadcast?.({ type: "catalog_update", productId, category: cat });
    sendSellerNewProduct(req.user!.email, { name: productName, id: productId }).catch(() => {});
    notifyNewProduct({ productName, productId, sellerEmail: req.user!.email }).catch(() => {});
    const push: PushPayload = {
      title: "Новый товар опубликован!",
      body: `«${productName}» успешно добавлен в каталог ARdesign`,
      url: `/model/${productId}`,
      tag: `product-${productId}`,
    };
    pushToUser(db, req.user!.id, push).catch(() => {});

    // Invalidate catalog cache so new product appears immediately
    catalogCache.delPrefix("cat:products:");

    // Background: fetch + optimize GLB from external URL, store locally
    if (model_url.startsWith("http")) {
      void optimizeGlbInBackground(db, productId, model_url).catch(e =>
        console.error(`[glb-optimizer] product ${productId}:`, (e as Error).message)
      );
    }
  });

  // POST /api/seller/optimize/:id — manually re-optimize a model
  router.post("/optimize/:id", authenticate, requireSeller, async (req: AuthRequest, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "invalid id" });

    const product = db.prepare(
      "SELECT id, model_url FROM products WHERE id = ? AND seller_id = ? AND is_active = 1"
    ).get(id, req.user!.id) as { id: number; model_url: string } | undefined;
    if (!product) return res.status(404).json({ error: "Not found" });

    res.json({ ok: true, message: "Optimization started" });
    void optimizeGlbInBackground(db, product.id, product.model_url).catch(e =>
      console.error(`[glb-optimizer] re-optimize ${id}:`, (e as Error).message)
    );
  });

  // GET /api/seller/analytics?period=7d|30d|90d
  router.get("/analytics", authenticate, requireSeller, async (req: AuthRequest, res) => {
    const sellerId = req.user!.id;
    const period = req.query.period as string;
    const days = period === "90d" ? 90 : period === "30d" ? 30 : 7;

    // Daily AR views for the period
    const dailyRows = db.prepare(`
      SELECT date(av.created_at) as day, count(*) as views
      FROM ar_views av
      JOIN products p ON p.id = av.model_id
      WHERE p.seller_id = ?
        AND av.created_at >= datetime('now', '-' || ? || ' days')
      GROUP BY day
      ORDER BY day ASC
    `).all(sellerId, days) as { day: string; views: number }[];

    // Per-product AR views
    const productRows = db.prepare(`
      SELECT p.id, p.name, p.thumbnail_url, count(av.id) as views
      FROM products p
      LEFT JOIN ar_views av ON av.model_id = p.id
        AND av.created_at >= datetime('now', '-' || ? || ' days')
      WHERE p.seller_id = ? AND p.is_active = 1
      GROUP BY p.id
      ORDER BY views DESC
      LIMIT 10
    `).all(days, sellerId) as { id: number; name: string; thumbnail_url: string | null; views: number }[];

    // Total for period vs previous period
    const total = (db.prepare(`
      SELECT count(*) as c FROM ar_views av
      JOIN products p ON p.id = av.model_id
      WHERE p.seller_id = ? AND av.created_at >= datetime('now', '-' || ? || ' days')
    `).get(sellerId, days) as { c: number }).c;

    const prevTotal = (db.prepare(`
      SELECT count(*) as c FROM ar_views av
      JOIN products p ON p.id = av.model_id
      WHERE p.seller_id = ?
        AND av.created_at >= datetime('now', '-' || ? || ' days')
        AND av.created_at < datetime('now', '-' || ? || ' days')
    `).get(sellerId, days * 2, days) as { c: number }).c;

    const trend = prevTotal > 0
      ? Math.round(((total - prevTotal) / prevTotal) * 100)
      : total > 0 ? 100 : 0;

    const { sellerFunnel, sellerProductFunnel } = await import("../lib/funnel.js");
    const funnel = sellerFunnel(db, sellerId, days);
    // Воронка по каждому своему товару (WHERE p.seller_id = ? — чужие не попадают).
    const funnel_by_product = sellerProductFunnel(db, sellerId, days);

    res.json({ days, total, trend, daily: dailyRows, by_product: productRows, funnel, funnel_by_product });
  });

  // GET /api/seller/my-products
  // Админ видит ВСЕ товары всех продавцов (модерация/обзор), продавец —
  // только свои. Для админа добавляем seller_email чтобы было видно чьё.
  router.get("/my-products", authenticate, requireSeller, (req: AuthRequest, res) => {
    const isAdmin = req.user!.role === "admin" && hasPermission(db, req.user as Parameters<typeof hasPermission>[1], "products");
    const sellerId = req.user!.id;
    const rows = db.prepare(`
      SELECT p.id, p.name, p.price, p.category, p.thumbnail_url, p.model_url,
             p.is_active, p.created_at, p.width_mm, p.height_mm, p.depth_mm,
             COUNT(av.id) as ar_views,
             u.email as seller_email
      FROM products p
      LEFT JOIN ar_views av ON av.model_id = p.id
      LEFT JOIN users u ON u.id = p.seller_id
      ${isAdmin ? "" : "WHERE p.seller_id = ?"}
      GROUP BY p.id
      ORDER BY p.created_at DESC
    `).all(...(isAdmin ? [] : [sellerId])) as {
      id: number; name: string; price: number; category: string;
      thumbnail_url: string | null; model_url: string | null;
      is_active: number; created_at: string; ar_views: number;
      width_mm: number; height_mm: number; depth_mm: number;
      seller_email: string | null;
    }[];
    res.json(rows);
  });

  // PATCH /api/seller/my-products/:id
  router.patch("/my-products/:id", authenticate, requireSeller, (req: AuthRequest, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid id" });

    // Verify ownership (admin может править ЛЮБОЙ товар — обзор/модерация).
    const isAdmin = req.user!.role === "admin" && hasPermission(db, req.user as Parameters<typeof hasPermission>[1], "products");
    const existing = (isAdmin
      ? db.prepare("SELECT id, model_url, width_mm, height_mm, depth_mm FROM products WHERE id = ?").get(id)
      : db.prepare("SELECT id, model_url, width_mm, height_mm, depth_mm FROM products WHERE id = ? AND seller_id = ?").get(id, req.user!.id)
    ) as { id: number; model_url: string | null; width_mm: number; height_mm: number; depth_mm: number } | undefined;
    if (!existing) return res.status(404).json({ error: "Product not found" });

    // Whitelist of patchable columns — keys never come from request body.
    // Расширено: размеры (width_mm/height_mm/depth_mm) для редактирования
    // габаритов IKEA-style + thumbnail_url для замены фото (новый файл
    // загружается через /upload-thumbnail/:id, возвращает URL, затем PATCH).
    const ALLOWED = ["name", "price", "is_active", "width_mm", "height_mm", "depth_mm", "thumbnail_url", "category"] as const;
    type PatchKey = typeof ALLOWED[number];
    const fragments: string[] = [];
    const params: unknown[] = [];

    const num = (v: unknown, min: number, max: number) =>
      v !== undefined && Number.isFinite(Number(v)) && Number(v) >= min && Number(v) <= max ? Number(v) : undefined;
    const candidates: Partial<Record<PatchKey, unknown>> = {
      name:          typeof req.body.name === "string" && req.body.name.trim() ? req.body.name.trim().slice(0, 200) : undefined,
      price:         req.body.price !== undefined && Number(req.body.price) >= 0 ? Number(req.body.price) : undefined,
      is_active:     req.body.is_active !== undefined ? (req.body.is_active ? 1 : 0) : undefined,
      width_mm:      num(req.body.width_mm, 10, 10000),
      height_mm:     num(req.body.height_mm, 10, 10000),
      depth_mm:      num(req.body.depth_mm, 5, 10000),
      thumbnail_url: typeof req.body.thumbnail_url === "string" && req.body.thumbnail_url.startsWith("/models/uploads/") ? req.body.thumbnail_url : undefined,
      category:      typeof req.body.category === "string" && VALID_CATEGORIES.has(req.body.category) ? req.body.category : undefined,
    };

    for (const key of ALLOWED) {
      if (candidates[key] !== undefined) {
        fragments.push(`${key} = ?`);
        params.push(candidates[key]);
      }
    }

    if (fragments.length === 0) return res.status(400).json({ error: "Nothing to update" });

    params.push(id);
    db.prepare(`UPDATE products SET ${fragments.join(", ")} WHERE id = ?`).run(...params);
    catalogCache.del(`cat:product:${id}`);
    catalogCache.delPrefix("cat:products:");
    // Audit: какие поля изменил этот юзер (для admin-журнала «кто что менял»).
    try {
      const changed = Object.fromEntries(ALLOWED.filter(k => candidates[k] !== undefined).map(k => [k, candidates[k]]));
      db.prepare("INSERT INTO audit_log (user_id, action, target) VALUES (?, ?, ?)").run(
        req.user!.id, isAdmin ? "admin_product_edit" : "product_edit", `${id}: ${JSON.stringify(changed).slice(0, 200)}`,
      );
    } catch { /* legacy */ }

    // Авто-масштабирование GLB под новые габариты Ш×В×Г. Запускаем в фоне
    // (тяжёлая операция), только для локально-загруженных моделей и если
    // размеры реально изменились. Внешние https-GLB не трогаем (read-only).
    const finalW = (candidates.width_mm  as number | undefined) ?? existing.width_mm;
    const finalH = (candidates.height_mm as number | undefined) ?? existing.height_mm;
    const finalD = (candidates.depth_mm  as number | undefined) ?? existing.depth_mm;
    const dimsChanged =
      candidates.width_mm !== undefined ||
      candidates.height_mm !== undefined ||
      candidates.depth_mm !== undefined;
    const isLocalUpload = !!existing.model_url && existing.model_url.startsWith("/models/uploads/");
    if (dimsChanged && isLocalUpload && finalW > 0 && finalH > 0 && finalD > 0) {
      void rescaleGlbInBackground(db, id, existing.model_url!, {
        width_mm: finalW, height_mm: finalH, depth_mm: finalD,
      }).catch(e => console.error(`[scale-glb] product ${id}:`, (e as Error).message));
    }

    res.json({ ok: true });
  });

  // POST /api/seller/my-products/:id/thumbnail — заменить фото товара.
  // Multipart: file = jpg/png/webp. Возвращает URL — кладёшь в PATCH.
  // Admin может менять у любого товара. Старый файл оставляем на диске
  // (не удаляем — на случай отката, диск дешёвый).
  router.post("/my-products/:id/thumbnail", authenticate, requireSeller,
    photoUpload.single("file"), async (req: AuthRequest, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid id" });
    const isAdmin = req.user!.role === "admin" && hasPermission(db, req.user as Parameters<typeof hasPermission>[1], "products");
    const existing = isAdmin
      ? db.prepare("SELECT id FROM products WHERE id = ?").get(id)
      : db.prepare("SELECT id FROM products WHERE id = ? AND seller_id = ?").get(id, req.user!.id);
    if (!existing) return res.status(404).json({ error: "Product not found" });
    const f = req.file;
    if (!f) return res.status(400).json({ error: "Файл не передан (поле 'file')" });
    if (!/\.(jpe?g|png|webp)$/i.test(f.originalname)) {
      return res.status(400).json({ error: "Только jpg/png/webp" });
    }
    // Перекодируем: проверка выше смотрит лишь на имя файла. sharp отбрасывает
    // всё, что не декодируется как картинка, и срезает EXIF (GPS).
    let clean: Buffer;
    try {
      const { prepareFacadePhoto } = await import("../lib/flat-glb.js");
      clean = (await prepareFacadePhoto(f.buffer, { trim: false })).photo;
    } catch {
      return res.status(400).json({ error: "Файл не похож на фото. Нужен jpg/png/webp." });
    }
    const fname = `product-${id}-${randomUUID().split("-")[0]}-thumb.jpg`;
    const modelsDir = path.join(process.cwd(), "public", "models", "uploads");
    if (!existsSync(modelsDir)) await mkdir(modelsDir, { recursive: true });
    const fullPath = path.join(modelsDir, fname);
    await writeFile(fullPath, clean);
    const url = `/models/uploads/${fname}`;
    // Сразу обновляем БД (одно действие — UI не делает второй PATCH).
    db.prepare("UPDATE products SET thumbnail_url = ? WHERE id = ?").run(url, id);
    catalogCache.del(`cat:product:${id}`);
    catalogCache.delPrefix("cat:products:");
    console.log(`[my-products/${id}/thumbnail] replaced → ${url} (${f.size}b)`);
    res.json({ ok: true, thumbnail_url: url });
  });

  // POST /api/seller/billing/extend-request — продавец нажал «Продлить
  // подписку». Шлём founder'у в Telegram сообщение с inline-кнопкой
  // «✅ Продлить на 30 дней». Founder проверяет оплату → жмёт → callback
  // в routes/telegram.ts ставит plan=pro + plan_ends_at = now+30d.
  // Никаких BePaid пока (опт-ин позже), полу-ручной процесс — но в ОДИН клик.
  router.post("/billing/extend-request", authenticate, requireSeller, async (req: AuthRequest, res) => {
    const me = req.user!;
    const row = db.prepare("SELECT email, plan, plan_ends_at FROM users WHERE id = ?").get(me.id) as { email?: string; plan?: string; plan_ends_at?: string } | undefined;
    const { sendTelegram, founderChatId } = await import("../lib/telegram.js");
    const chat = founderChatId();
    if (chat) {
      const endsLine = row?.plan_ends_at
        ? `📅 Текущий срок: до ${new Date(row.plan_ends_at).toLocaleDateString("ru-RU")}`
        : "📅 Подписка не активна";
      await sendTelegram(chat,
        `💳 <b>Запрос на продление</b>\n` +
        `👤 ${row?.email ?? "?"}\n` +
        `💼 План: ${row?.plan ?? "free"}\n` +
        endsLine + "\n\n" +
        `Проверьте оплату на расчётном счёте и нажмите кнопку — продавец будет разблокирован.`,
        [[{ text: "✅ Продлить на 30 дней", callback_data: `extend:${me.id}` }]],
      );
    }
    try { db.prepare("INSERT INTO audit_log (user_id, action, target) VALUES (?, ?, ?)").run(me.id, "subscription_extend_request", row?.email ?? ""); } catch { /* legacy */ }
    res.json({ ok: true });
  });

  // DELETE /api/seller/my-products/:id  (soft delete)
  router.delete("/my-products/:id", authenticate, requireSeller, (req: AuthRequest, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid id" });

    // НАСТОЯЩЕЕ удаление (раньше был UPDATE is_active=0 → товар «удалялся», но
    // всплывал в «Скрытые»). Сносим строку + связанные цвета/рефералы + файл
    // загруженной модели. ar_views оставляем (исторический счётчик; JOIN с
    // products скрывает осиротевшие записи из публичных лент).
    // Admin удаляет ЛЮБОЙ товар (модерация). Продавец — только свой.
    const isAdmin = req.user!.role === "admin" && hasPermission(db, req.user as Parameters<typeof hasPermission>[1], "products");
    const row = isAdmin
      ? db.prepare("SELECT id, model_url FROM products WHERE id = ?").get(id) as { id: number; model_url: string | null } | undefined
      : db.prepare("SELECT id, model_url FROM products WHERE id = ? AND seller_id = ?").get(id, req.user!.id) as { id: number; model_url: string | null } | undefined;
    if (!row) return res.status(404).json({ error: "Product not found" });

    const del = db.transaction(() => {
      db.prepare("DELETE FROM product_colors WHERE product_id = ?").run(id);
      try { db.prepare("DELETE FROM referral_links WHERE model_id = ?").run(id); } catch { /* legacy schema — skip */ }
      if (isAdmin) db.prepare("DELETE FROM products WHERE id = ?").run(id);
      else db.prepare("DELETE FROM products WHERE id = ? AND seller_id = ?").run(id, req.user!.id);
      // Audit удаления — критично для админ-журнала «кто удалил».
      try {
        db.prepare("INSERT INTO audit_log (user_id, action, target) VALUES (?, ?, ?)").run(
          req.user!.id, isAdmin ? "admin_product_delete" : "product_delete", String(id),
        );
      } catch { /* legacy */ }
    });
    del();

    // Удаляем файл модели, если он загружен нами (/models/uploads/…).
    if (row.model_url && row.model_url.startsWith("/models/uploads/")) {
      const filePath = path.join(process.cwd(), "public", row.model_url);
      rm(filePath, { force: true }).catch(() => { /* файла нет — ок */ });
    }

    catalogCache.del(`cat:product:${id}`);
    catalogCache.delPrefix("cat:products:");
    res.json({ ok: true });
  });

  // POST /api/referrals
  router.post("/referrals", authenticate, requireSeller, (req: AuthRequest, res) => {
    const modelId = parseId(req.body.model_id);
    if (!modelId) return res.status(400).json({ error: "model_id required" });

    const product = db.prepare(
      "SELECT id FROM products WHERE id = ? AND (seller_id = ? OR ? = 'admin') AND is_active = 1"
    ).get(modelId, req.user!.id, req.user!.role);
    if (!product) return res.status(404).json({ error: "Product not found" });

    const slug = `ref_${req.user!.id}_${modelId}_${randomUUID().slice(0, 8)}`;
    const dp = Math.min(Math.max(Number(req.body.discount_percent) || 0, 0), 50);

    try {
      db.prepare("INSERT INTO referral_links (seller_id, model_id, slug, discount_percent) VALUES (?, ?, ?, ?)").run(req.user!.id, modelId, slug, dp);
      res.json({ slug, url: `/model/${modelId}?ref=${slug}` });
    } catch {
      res.status(409).json({ error: "Could not create referral link" });
    }
  });

  // ── Product colours (RAL preset OR seller custom hex) ─────────────────
  // POST /api/seller/products/:id/colors  { hex, name, ral_code? }
  // PATCH /api/seller/products/:id/colors/:colorId  { name?, sort_order? }
  // DELETE /api/seller/products/:id/colors/:colorId
  router.post("/products/:id/colors", authenticate, requireSeller, (req: AuthRequest, res) => {
    const productId = parseId(req.params.id);
    if (!productId) return res.status(400).json({ error: "Invalid product id" });

    // Ownership check — sellers may only configure their own products
    const owns = db.prepare("SELECT 1 FROM products WHERE id = ? AND seller_id = ?").get(productId, req.user!.id);
    if (!owns) return res.status(404).json({ error: "Product not found" });

    // Validate hex client-side (#rgb or #rrggbb) — rejecting at the boundary,
    // not at the DB. Name is bounded, ral_code optional but bounded.
    const rawHex = typeof req.body.hex === "string" ? req.body.hex.trim() : "";
    if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(rawHex)) {
      return res.status(422).json({ error: "Hex must be #rgb or #rrggbb" });
    }
    const hex = rawHex.toLowerCase().length === 4
      ? `#${rawHex[1]}${rawHex[1]}${rawHex[2]}${rawHex[2]}${rawHex[3]}${rawHex[3]}`.toLowerCase()
      : rawHex.toLowerCase();
    const name = typeof req.body.name === "string" ? req.body.name.trim().slice(0, 60) : "";
    if (!name) return res.status(422).json({ error: "Name required" });
    const ralCode = typeof req.body.ral_code === "string"
      ? req.body.ral_code.trim().slice(0, 16) || null
      : null;

    const result = db.prepare(`
      INSERT INTO product_colors (product_id, hex, name, ral_code, sort_order)
      VALUES (?, ?, ?, ?, COALESCE((SELECT MAX(sort_order)+1 FROM product_colors WHERE product_id = ?), 0))
    `).run(productId, hex, name, ralCode, productId);

    res.status(201).json({ id: result.lastInsertRowid, product_id: productId, hex, name, ral_code: ralCode });
  });

  router.delete("/products/:id/colors/:colorId", authenticate, requireSeller, (req: AuthRequest, res) => {
    const productId = parseId(req.params.id);
    const colorId = parseId(req.params.colorId);
    if (!productId || !colorId) return res.status(400).json({ error: "Invalid id" });

    // Single statement guards both ownership and color membership.
    const r = db.prepare(`
      DELETE FROM product_colors
      WHERE id = ? AND product_id = ?
        AND product_id IN (SELECT id FROM products WHERE seller_id = ?)
    `).run(colorId, productId, req.user!.id);
    if (r.changes === 0) return res.status(404).json({ error: "Colour not found" });
    res.json({ ok: true });
  });

  // GET /api/seller/inquiries — входящие заявки этого продавца (CRM-lite).
  // Нужно для управления лидами + заполнения 3-й стадии воронки («Продано»).
  router.get("/inquiries", authenticate, requireSeller, (req: AuthRequest, res) => {
    const rows = db.prepare(`
      SELECT i.id, i.buyer_name, i.buyer_contact, i.message, i.converted, i.created_at,
             p.name AS product_name, p.id AS product_id
      FROM inquiries i
      LEFT JOIN products p ON p.id = i.product_id
      WHERE i.seller_id = ?
      ORDER BY i.created_at DESC, i.id DESC
      LIMIT 200
    `).all(req.user!.id);
    res.json(rows);
  });

  // POST /api/seller/inquiries/:id/convert — продавец отмечает сделку закрытой
  // (покупка офлайн — авто-трекинг невозможен). Тоггл converted 0↔1.
  router.post("/inquiries/:id/convert", authenticate, requireSeller, (req: AuthRequest, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid id" });
    const sold = req.body?.converted ? 1 : 0;
    const r = db.prepare(
      "UPDATE inquiries SET converted = ? WHERE id = ? AND seller_id = ?"
    ).run(sold, id, req.user!.id);
    if (r.changes === 0) return res.status(404).json({ error: "Inquiry not found" });
    res.json({ ok: true, converted: !!sold });
  });

  // POST /api/seller/upload-glb — продавец загружает свой готовый GLB.
  // multipart/form-data: file (GLB до 32MB) + name + category + опц. thumbnail
  // (jpg/png/webp — то же фото будет показываться в карточке каталога).
  router.post("/upload-glb", authenticate, requireSeller, glbUpload.fields([
    { name: "file", maxCount: 1 },
    { name: "thumbnail", maxCount: 1 },
  ]), async (req: AuthRequest, res) => {
    const files = req.files as Record<string, Express.Multer.File[] | undefined>;
    const file = files?.file?.[0];
    const thumbFile = files?.thumbnail?.[0];
    if (!file) return res.status(400).json({ error: "Файл не передан (поле 'file')" });

    const name = String((req.body?.name ?? "")).trim().slice(0, 200);
    const category = String((req.body?.category ?? "")).trim();
    if (!name) return res.status(400).json({ error: "Укажите название товара" });
    if (!VALID_CATEGORIES.has(category)) return res.status(400).json({ error: "Неверная категория" });

    // Magic-bytes валидация — защита от поддельного расширения
    const isGlb  = file.originalname.toLowerCase().endsWith(".glb");
    const isGltf = file.originalname.toLowerCase().endsWith(".gltf");
    if (isGlb && !isValidGlb(file.buffer))  return res.status(400).json({ error: "Файл не является валидным .glb (неверный заголовок)" });
    if (isGltf && !isValidGltf(file.buffer)) return res.status(400).json({ error: "Файл не является валидным .gltf (JSON ошибка)" });

    // Slug — только ASCII (Scene Viewer не открывает GLB с кириллицей в URL).
    const slug = slugifyAscii(name);
    const suffix = randomUUID().split("-")[0];
    const ext = isGlb ? "glb" : "gltf";
    const filename = `${slug}-${suffix}.${ext}`;
    // ВАЖНО: загрузки идут в public/models/uploads/ — этот каталог исключён
    // из rsync --delete в deploy/update.sh, поэтому файлы НЕ стираются при
    // следующем деплое (раньше public/models синхронизировался из репо и
    // пользовательские модели удалялись → /model/14,15 «не найдено»).
    const modelsDir = path.join(process.cwd(), "public", "models", "uploads");
    if (!existsSync(modelsDir)) await mkdir(modelsDir, { recursive: true });
    // Pipeline для GLB:
    //   normalize — ВКЛ по умолчанию. Доказано безопасен (гард геометрии
    //     внутри: при потере вершин откатывает на оригинал) + чинит webp/
    //     quantization — РЕАЛЬНУЮ причину белого экрана в Scene Viewer.
    //     Выключить: DISABLE_GLB_NORMALIZE=1.
    //   watermark — ВЫКЛ по умолчанию. На сложных реальных моделях давал
    //     «модель из тени» — источник риска, а бренд-знак не критичен.
    //     Включить (на свой риск): ENABLE_GLB_WATERMARK=1.
    // Размеры (мм) — берём из формы, fallback 900×2050×40 (типичная дверь).
    // Нужны и для масштаба модели в пайплайне ниже, и для записи в БД.
    const wmm = Math.max(50, Math.min(5000, parseInt(String(req.body?.width_mm  || "900"),  10) || 900));
    const hmm = Math.max(50, Math.min(5000, parseInt(String(req.body?.height_mm || "2050"), 10) || 2050));
    const dmm = Math.max(5,  Math.min(5000, parseInt(String(req.body?.depth_mm  || "40"),   10) || 40));

    const t0 = Date.now();
    let finalBuffer: Uint8Array | Buffer = file.buffer;
    let normalizedNote = "";
    if (isGlb) {
      let after: Uint8Array | Buffer = file.buffer;
      if (process.env.DISABLE_GLB_NORMALIZE === "1") {
        normalizedNote = " normalize=OFF";
      } else {
        const norm = await normalizeGlb(file.buffer);
        after = norm.buffer;
        normalizedNote = norm.changed
          ? ` normalized=[${norm.fixed.join(",")}] ${norm.originalSize}→${norm.finalSize}b`
          : " normalize=noop";
      }
      // Авто-масштаб под введённые Ш×В×Г — модели из Meshy/Blender приходят в
      // условных единицах → в AR неверный размер. Ставим bbox = реальным мм.
      // Выключить: DISABLE_GLB_AUTOSCALE=1.
      if (process.env.DISABLE_GLB_AUTOSCALE !== "1") {
        try {
          const { scaleGlbToDimensions } = await import("../lib/normalize-glb.js");
          const scaled = await scaleGlbToDimensions(after, { width_mm: wmm, height_mm: hmm, depth_mm: dmm });
          if (scaled.changed) {
            after = scaled.buffer;
            normalizedNote += ` autoscaled=${wmm}×${hmm}×${dmm}мм`;
          }
        } catch (e) {
          console.warn(`[upload-glb] autoscale skip: ${(e as Error).message}`);
        }
      }
      if (process.env.ENABLE_GLB_WATERMARK === "1") {
        finalBuffer = await watermarkGlb(after);
      } else {
        finalBuffer = after;
        normalizedNote += " watermark=OFF";
      }
    }
    // Раньше «watermark=yes» выводилось по факту смены размера файла — а его
    // меняет и normalize, и авто-масштаб. Лог врал при выключенном watermark.
    const watermarkOk = isGlb && process.env.ENABLE_GLB_WATERMARK === "1";
    const fullPath = path.join(modelsDir, filename);
    try {
      await writeFile(fullPath, finalBuffer);
    } catch (e) {
      // Заливка в файловую систему — единственный шаг где упасть = тихая потеря
      // товара (DB row будет ссылаться на несуществующий файл). Логируем громко
      // + пушим в error-sink (агент-надзиратель → Telegram founder'у).
      const msg = (e as Error).message;
      console.error(`[upload-glb] WRITE FAILED dst=${fullPath} size=${finalBuffer.length} err=${msg}`);
      const { recordError } = await import("../lib/error-sink.js");
      recordError("upload-glb:write-failed", msg, { path: fullPath, size: finalBuffer.length });
      return res.status(500).json({ error: "Не удалось сохранить файл модели. Проверьте права на каталог public/models/uploads/." });
    }
    const modelUrl = `/models/uploads/${filename}`;
    console.log(`[upload-glb] saved ${modelUrl} (${finalBuffer.length}b, watermark=${watermarkOk ? "yes" : "no"}${normalizedNote}, ${Date.now() - t0}ms)`);

    // Фото товара (опционально) — то же фото попадёт в карточку каталога и в
    // Nano Banana как input. Папка uploads — переживает деплой.
    let thumbnailUrl = "";
    if (thumbFile) {
      // Всегда перекодируем в JPEG: EXIF (GPS мастерской продавца) и «хвосты»
      // исходного файла в публичный каталог не попадают.
      const thumbName = `${slug}-${suffix}-thumb.jpg`;
      const thumbPath = path.join(modelsDir, thumbName);
      try {
        const { prepareFacadePhoto } = await import("../lib/flat-glb.js");
        const { photo: cleanThumb } = await prepareFacadePhoto(thumbFile.buffer, { trim: false });
        await writeFile(thumbPath, cleanThumb);
        thumbnailUrl = `/models/uploads/${thumbName}`;
        console.log(`[upload-glb] thumb saved ${thumbnailUrl} (${thumbFile.size}b)`);
      } catch (e) {
        // Thumb fail НЕ блокирует создание товара (GLB важнее), но громко
        // логируем — это типичный «карточка без обложки» баг.
        const msg = (e as Error).message;
        console.error(`[upload-glb] THUMB FAILED dst=${thumbPath} err=${msg}`);
        const { recordError } = await import("../lib/error-sink.js");
        recordError("upload-glb:thumb-failed", msg, { path: thumbPath });
      }
    } else {
      console.log(`[upload-glb] no thumb attached for "${name}" — карточка покажет fallback (категория)`);
    }

    // Производитель (опционально) — свободный текст. Если такого нет в БД,
    // создаём новую запись со slug ASCII (раньше категории «мебель/свет» не
    // показывали ряд брендов, потому что у товаров не было manufacturer_id).
    const mfrName = String((req.body?.manufacturer ?? "")).trim().slice(0, 80);
    let manufacturerId: number | null = null;
    if (mfrName) {
      const mfrSlug = slugifyAscii(mfrName, 50, "brand");
      const existing = db.prepare("SELECT id FROM manufacturers WHERE slug = ?").get(mfrSlug) as { id: number } | undefined;
      manufacturerId = existing
        ? existing.id
        : Number(db.prepare("INSERT INTO manufacturers (name, slug) VALUES (?, ?)").run(mfrName, mfrSlug).lastInsertRowid);
    }

    // Создаём товар. price=0 (модель ARdesign — цена договорная).
    // КРИТИЧНО: thumbnail_url биндим из загруженного файла (был bug — стояла
    // литеральная '' и фото продавца игнорировалось, в каталоге пусто).
    const result = db.prepare(`
      INSERT INTO products (name, description, price, category, manufacturer_id, model_url, thumbnail_url, width_mm, height_mm, depth_mm, seller_id, is_active)
      VALUES (?, '', 0, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `).run(name, category, manufacturerId, modelUrl, thumbnailUrl || null, wmm, hmm, dmm, req.user!.id);

    const productId = result.lastInsertRowid as number;
    catalogCache.clear();
    // WebSocket-броадкаст: открытые вкладки CatalogPage подписаны на /ws и
    // делают reloadProducts() на это событие → новый товар появляется мгновенно
    // без F5 (раньше «появляется только после деплоя» = после accidental
    // page reload). См. useLiveCatalog.ts.
    const broadcast = req.app.locals.broadcast as ((e: { type: string; [k: string]: unknown }) => void) | undefined;
    broadcast?.({ type: "catalog_update", productId, category });
    notifyNewProduct({ productName: name, productId, sellerEmail: req.user!.email }).catch(() => {});
    res.json({ ok: true, id: productId, model_url: modelUrl });
  });

  return router;
}

// ── GLB background optimizer ──────────────────────────────────────────────
const MODELS_DIR = path.resolve("public/models/optimized");

async function optimizeGlbInBackground(
  db: import("better-sqlite3").Database,
  productId: number,
  sourceUrl: string,
): Promise<void> {
  // Fetch the GLB (supports both http(s) and local /models/ paths)
  let inputBuffer: Uint8Array;
  if (sourceUrl.startsWith("http")) {
    const r = await fetch(sourceUrl);
    if (!r.ok) throw new Error(`fetch ${sourceUrl}: ${r.status}`);
    inputBuffer = new Uint8Array(await r.arrayBuffer());
  } else {
    // Local path like /models/door.glb
    const localPath = path.resolve("public" + sourceUrl);
    inputBuffer = new Uint8Array(await readFile(localPath));
  }

  // Dynamic import — keeps startup fast
  const { optimizeGlb } = await import("../lib/glb-optimizer.js");
  const { buffer, stats } = await optimizeGlb(inputBuffer, { simplifyRatio: 0.8 });

  // Авто-масштаб под габариты товара (фото→AI/Meshy модели приходят в условных
  // единицах). Берём размеры из БД (заданы при создании товара).
  let finalBuffer: Uint8Array = buffer;
  if (process.env.DISABLE_GLB_AUTOSCALE !== "1") {
    const dims = db.prepare("SELECT width_mm, height_mm, depth_mm FROM products WHERE id = ?")
      .get(productId) as { width_mm: number; height_mm: number; depth_mm: number } | undefined;
    if (dims && dims.width_mm > 0 && dims.height_mm > 0 && dims.depth_mm > 0) {
      try {
        const { scaleGlbToDimensions } = await import("../lib/normalize-glb.js");
        const scaled = await scaleGlbToDimensions(buffer, dims);
        if (scaled.changed) finalBuffer = scaled.buffer;
      } catch (e) { console.warn(`[glb-optimizer] autoscale skip product ${productId}: ${(e as Error).message}`); }
    }
  }

  // Write optimized file
  if (!existsSync(MODELS_DIR)) await mkdir(MODELS_DIR, { recursive: true });
  const filename = `product_${productId}_opt.glb`;
  const outPath = path.join(MODELS_DIR, filename);
  await writeFile(outPath, finalBuffer);

  const newUrl = `/models/optimized/${filename}`;
  db.prepare("UPDATE products SET model_url = ? WHERE id = ?").run(newUrl, productId);
  // Bust caches so the FE sees the optimized model URL on next request,
  // not after the LRU TTL expires (was up to 30s of stale model_url).
  catalogCache.del(`cat:product:${productId}`);
  catalogCache.delPrefix("cat:products:");

  console.log(
    `[glb-optimizer] product ${productId}: ${stats.inputBytes}B → ${stats.outputBytes}B` +
    ` (${Math.round(stats.compressionRatio * 100)}%, saved ${stats.savedKb}KB) → ${newUrl}`
  );
}

// ── GLB авто-масштабирование под габариты (фон) ───────────────────────────
// Перезаписывает локальный файл модели так, чтобы её bbox = введённым Ш×В×Г.
// Работает только с /models/uploads/* (наши файлы); внешние URL не трогаем.
async function rescaleGlbInBackground(
  db: import("better-sqlite3").Database,
  productId: number,
  modelUrl: string,
  dims: { width_mm: number; height_mm: number; depth_mm: number },
): Promise<void> {
  if (!modelUrl.startsWith("/models/uploads/")) return;
  const localPath = path.resolve("public" + modelUrl);
  if (!existsSync(localPath)) return;

  const input = new Uint8Array(await readFile(localPath));
  const { scaleGlbToDimensions } = await import("../lib/normalize-glb.js");
  const result = await scaleGlbToDimensions(input, dims);
  if (!result.changed) return;

  await writeFile(localPath, result.buffer);
  // Bust caches — FE/Scene Viewer должны увидеть перемасштабированный файл.
  catalogCache.del(`cat:product:${productId}`);
  catalogCache.delPrefix("cat:products:");
  console.log(`[scale-glb] product ${productId}: rescaled to ${dims.width_mm}×${dims.height_mm}×${dims.depth_mm}мм → ${modelUrl}`);
}
