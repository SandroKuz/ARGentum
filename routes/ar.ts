import { Router } from "express";
import { rateLimit, ipKeyGenerator } from "express-rate-limit";
import { createHmac, createHash, randomBytes } from "crypto";
import type { RouteDeps, AuthRequest, SafeUserRow } from "./_types.js";
import { feedCache } from "../lib/cache.js";
import { trackFunnel, parseSource } from "../lib/funnel.js";

const RECENT_FEED_KEY = "ar:recent:v1";

const MESHY_API = "https://api.meshy.ai/openapi/v2";

// ─── R2 server-side signed PUT helper ────────────────────────────────────────
function hmacBuf(key: string | Buffer, data: string): Buffer {
  return createHmac("sha256", key).update(data).digest();
}
function hmacHex(key: string | Buffer, data: string): string {
  return createHmac("sha256", key).update(data).digest("hex");
}
function sha256Hex(data: Buffer | string): string {
  return createHash("sha256").update(data).digest("hex");
}

async function uploadBase64ToR2(
  dataUrl: string,
  r2: { accountId: string; accessKeyId: string; secretAccessKey: string; bucket: string; publicBase: string },
): Promise<string | null> {
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx === -1) return null;
  const header = dataUrl.slice(0, commaIdx);
  const mimeMatch = header.match(/data:([^;]+);base64/);
  if (!mimeMatch) return null;

  const mimeType = mimeMatch[1];
  if (!["image/jpeg", "image/png", "image/webp"].includes(mimeType)) return null;
  const ext = mimeType === "image/jpeg" ? "jpg" : mimeType === "image/png" ? "png" : "webp";

  const body = Buffer.from(dataUrl.slice(commaIdx + 1), "base64");
  const rand = randomBytes(4).toString("hex");
  const key = `try/${Date.now()}_${rand}.${ext}`;

  const { accountId, accessKeyId, secretAccessKey, bucket } = r2;
  const host = `${accountId}.r2.cloudflarestorage.com`;
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "").slice(0, 15) + "Z";
  const dateStamp = amzDate.slice(0, 8);
  const bodyHash = sha256Hex(body);
  const credentialScope = `${dateStamp}/auto/s3/aws4_request`;

  const canonicalHeaders = `content-type:${mimeType}\nhost:${host}\nx-amz-content-sha256:${bodyHash}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = "content-type;host;x-amz-content-sha256;x-amz-date";
  const canonicalRequest = ["PUT", `/${bucket}/${key}`, "", canonicalHeaders, signedHeaders, bodyHash].join("\n");
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, credentialScope, sha256Hex(canonicalRequest)].join("\n");
  const signingKey = hmacBuf(hmacBuf(hmacBuf(hmacBuf(`AWS4${secretAccessKey}`, dateStamp), "auto"), "s3"), "aws4_request");
  const signature = hmacHex(signingKey, stringToSign);

  const authHeader = `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope},SignedHeaders=${signedHeaders},Signature=${signature}`;
  const url = `https://${host}/${bucket}/${key}`;

  const res = await fetch(url, {
    method: "PUT",
    headers: {
      "Content-Type": mimeType,
      "x-amz-content-sha256": bodyHash,
      "x-amz-date": amzDate,
      "Authorization": authHeader,
    },
    body,
  });
  if (!res.ok) return null;

  return `${r2.publicBase}/${key}`;
}

export function arRouter({ db, stmts, optionalAuth, authenticate, parseId, countArViews, FREE_AR_LIMIT, MESHY_API_KEY, R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_URL }: RouteDeps) {
  const router = Router();

  // GET /api/quota
  router.get("/quota", optionalAuth, (req: AuthRequest, res) => {
    const user = req.user;
    // Pro-план ИЛИ персонал (admin/seller) — безлимит. Продавцу и админу
    // нелепо считать «бесплатные примерки» собственного каталога.
    if (user?.plan === "pro" || user?.role === "admin" || user?.role === "seller") {
      return res.json({ plan: "pro", used: 0, limit: null, remaining: null, plan_ends_at: user?.plan_ends_at ?? null });
    }
    // AR для покупателя без лимита (ноябрь 2026): limit/remaining = null → UI
    // показывает «∞». used оставлен для статистики в кабинете.
    const used = countArViews(user ?? null, req.sessionId!);
    res.json({
      plan: user?.plan || "free",
      used,
      limit: null,
      remaining: null,
      ar_credits: user?.ar_credits ?? 0,
    });
  });

  // GET /api/ar/recent — anonymized live activity feed for social proof (no auth required)
  // Cached 10s in feedCache: query touches 2 JOINs and is hit hundreds of times/min on busy pages.
  router.get("/ar/recent", (_req, res) => {
    const cached = feedCache.get(RECENT_FEED_KEY) as unknown[] | undefined;
    if (cached) return res.json(cached);

    const rows = db.prepare(`
      SELECT p.name as product_name, p.category,
             av.created_at,
             CASE WHEN u.email IS NOT NULL
               THEN SUBSTR(u.email, 1, 1) || '***'
               ELSE 'Гость'
             END as user_hint
      FROM ar_views av
      JOIN products p ON p.id = av.model_id
      LEFT JOIN users u ON u.id = av.user_id
      WHERE p.is_active = 1
        AND av.model_id > 0
      ORDER BY av.created_at DESC
      LIMIT 10
    `).all() as { product_name: string; category: string; created_at: string; user_hint: string }[];

    const now = Date.now();
    const result = rows.map(r => ({
      product_name: r.product_name,
      category: r.category,
      minutes_ago: Math.max(1, Math.round((now - new Date(r.created_at).getTime()) / 60000)),
    }));

    feedCache.set(RECENT_FEED_KEY, result);
    res.json(result);
  });

  // POST /api/ar-views (also kept as /ar-view for backwards compatibility)
  // Клиент (src/lib/api.ts trackArView) шлёт на /ar-view — алиаса не было,
  // все просмотры уходили в 404: у продавцов в кабинете всегда 0 и квота
  // покупателя не считалась. Регистрируем оба пути.
  // Лимит на счётчик просмотров: без него скрипт накручивал статистику
  // продавцов (исследование MONETIZATION-2026-11). 60/мин с IP — с запасом
  // для живого человека, который листает примерки.
  const arViewLimiter = process.env.DISABLE_RATE_LIMIT === "1"
    ? ((_q: unknown, _s: unknown, next: () => void) => next()) as import("express").RequestHandler
    : rateLimit({ windowMs: 60 * 1000, max: 60, keyGenerator: (req) => ipKeyGenerator(req.ip ?? "unknown"), standardHeaders: true, legacyHeaders: false, message: { error: "Слишком много запросов" } });
  router.post(["/ar-views", "/ar-view"], arViewLimiter, optionalAuth, (req: AuthRequest, res) => {
    const modelId = parseId(req.body.model_id);
    if (!modelId) return res.status(400).json({ error: "model_id must be a positive integer" });
    if (!stmts.checkProductActive.get(modelId)) return res.status(404).json({ error: "Product not found" });

    const user = req.user;
    // Безлимит для pro-плана и персонала (admin/seller).
    if (user?.plan === "pro" || user?.role === "admin" || user?.role === "seller") {
      stmts.insertArView.run(req.sessionId, user.id, modelId);
      trackFunnel(db, req.sessionId, modelId, "ar_start", parseSource(req.body.src));
      return res.json({ allowed: true, plan: "pro" });
    }

    // Решение основателя (ноябрь 2026): AR для покупателя бесплатен без лимита,
    // платит продавец. Раньше после FREE_AR_LIMIT шёл 402 — и примерка даже не
    // попадала в воронку продавца. Исследование: AR сами ищут ~6% покупателей
    // (Baymard 2024), лимит резал и без того узкую воронку до заявки.
    stmts.insertArView.run(req.sessionId, user?.id ?? null, modelId);
    trackFunnel(db, req.sessionId, modelId, "ar_start", parseSource(req.body.src));

    // Buyer-to-buyer referral reward — first AR view of an invited user
    // grants the inviter +1 AR credit (capped at FREE_AR_LIMIT × 5 = 15
    // through stmts.creditBonus). Single reward per invitee enforced by
    // referral_rewarded flag → no infinite-loop self-rewards.
    if (user?.id) {
      const ref = db.prepare(
        "SELECT referred_by, referral_rewarded FROM users WHERE id = ?"
      ).get(user.id) as { referred_by: number | null; referral_rewarded: number } | undefined;
      if (ref?.referred_by && !ref.referral_rewarded && ref.referred_by !== user.id) {
        db.transaction(() => {
          db.prepare("UPDATE users SET referral_rewarded = 1 WHERE id = ?").run(user.id);
          stmts.creditBonus.run(1, FREE_AR_LIMIT * 5, ref.referred_by);
        })();
        // Best-effort audit; non-blocking.
        try {
          db.prepare(
            "INSERT INTO audit_log (user_id, action, target) VALUES (?, 'referral_reward', ?)"
          ).run(ref.referred_by, String(user.id));
        } catch { /* audit_log shape may differ in legacy DBs — ignore */ }
      }
    }

    res.json({ allowed: true, plan: "free" });
  });

  // POST /api/funnel — шаги воронки, которые видит только клиент: открыл
  // карточку товара и поставил модель в комнате. Обезличенно (см. lib/funnel.ts).
  const funnelLimiter = process.env.DISABLE_RATE_LIMIT === "1"
    ? ((_req: unknown, _res: unknown, next: () => void) => next())
    : rateLimit({ windowMs: 10 * 60 * 1000, max: 120, standardHeaders: true, legacyHeaders: false, message: { error: "Too many events" } });
  router.post("/funnel", funnelLimiter, (req: AuthRequest, res) => {
    const productId = parseId(req.body?.product_id);
    const step = req.body?.step;
    if (!productId || (step !== "view" && step !== "placed")) return res.status(400).json({ error: "bad event" });
    if (!stmts.checkProductActive.get(productId)) return res.status(404).json({ error: "Product not found" });
    trackFunnel(db, req.sessionId, productId, step, parseSource(req.body?.src));
    res.status(204).end();
  });

  // POST /api/referral-bonus — atomic transaction prevents race conditions
  const bonusLimiter = rateLimit({
    windowMs: 24 * 60 * 60 * 1000,
    max: 2,
    message: { error: "Bonus limit reached for today" },
  });

  router.post("/referral-bonus", bonusLimiter, authenticate, (req: AuthRequest, res) => {
    const bonus = 5;
    const MAX_CREDITS = 50;
    const user = req.user as SafeUserRow;

    if ((user.ar_credits ?? 0) >= MAX_CREDITS) {
      return res.status(400).json({ error: "Maximum bonus credits reached" });
    }

    const today = new Date().toISOString().slice(0, 10);
    let claimed = false;

    db.transaction(() => {
      if (stmts.checkBonusToday.get(user.id, today)) { claimed = true; return; }
      stmts.insertBonusView.run(req.sessionId, user.id, -999);
      stmts.creditBonus.run(bonus, MAX_CREDITS, user.id);
    })();

    if (claimed) return res.status(409).json({ error: "Bonus already claimed today" });
    res.json({ ok: true, bonus, message: `+${bonus} AR просмотров добавлено` });
  });

  // ─── "Try your own object" — public, rate-limited ──────────────────────────
  const tryLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 5,
    keyGenerator: (req) => ipKeyGenerator(req.ip ?? "unknown"),
    message: { error: "Слишком много запросов. Попробуйте снова через час." },
    standardHeaders: true, legacyHeaders: false,
  });
  const tryPollLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 60,
    keyGenerator: (req) => ipKeyGenerator(req.ip ?? "unknown"),
    message: { error: "Too many poll requests" },
  });

  // Потолок расходов на Meshy: каждая генерация стоит денег (~1,8 BYN), а
  // эндпоинт публичный. Почасового лимита на IP мало (5/ч × 24 = 120 запусков
  // в сутки с одного адреса), поэтому ещё суточные потолки: на IP и общий.
  // Хранится в БД, чтобы рестарт процесса не обнулял счётчик.
  db.exec(`CREATE TABLE IF NOT EXISTS try_object_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ip_hash TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  ); CREATE INDEX IF NOT EXISTS idx_try_object_day ON try_object_log(created_at);`);
  const TRY_DAILY_GLOBAL = Math.max(0, Number(process.env.TRY_OBJECT_DAILY_CAP ?? 30) || 0);
  const TRY_DAILY_PER_IP = 3;
  const tryCountAll = db.prepare("SELECT count(*) AS c FROM try_object_log WHERE created_at >= datetime('now','start of day')");
  const tryCountIp  = db.prepare("SELECT count(*) AS c FROM try_object_log WHERE ip_hash = ? AND created_at >= datetime('now','start of day')");
  const tryInsert   = db.prepare("INSERT INTO try_object_log (ip_hash) VALUES (?)");
  const ipHash = (ip: string) => createHash("sha256").update(ip).digest("hex").slice(0, 32);

  // POST /api/ar/try-object
  router.post("/ar/try-object", tryLimiter, async (req, res) => {
    if (!MESHY_API_KEY) {
      return res.status(503).json({ error: "3D генерация не настроена. Попробуйте позже." });
    }
    const ipH = ipHash(req.ip ?? "unknown");
    if ((tryCountIp.get(ipH) as { c: number }).c >= TRY_DAILY_PER_IP) {
      return res.status(429).json({ error: "На сегодня лимит примерок своих предметов исчерпан. Попробуйте завтра." });
    }
    if ((tryCountAll.get() as { c: number }).c >= TRY_DAILY_GLOBAL) {
      return res.status(429).json({ error: "Сегодня очень много желающих. Попробуйте завтра." });
    }

    const { image_data } = req.body as { image_data?: string };
    if (!image_data || typeof image_data !== "string") {
      return res.status(400).json({ error: "image_data обязательно" });
    }
    if (image_data.length > 8 * 1024 * 1024) {
      return res.status(413).json({ error: "Файл слишком большой. Максимум 5 МБ." });
    }

    let imageUrl: string;

    if (image_data.startsWith("data:image/")) {
      const r2Ready = !!(R2_ACCOUNT_ID && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY && R2_BUCKET);
      if (!r2Ready) {
        return res.status(503).json({ error: "Загрузка изображений не настроена. Попробуйте в production." });
      }
      const publicBase = (R2_PUBLIC_URL ?? `https://pub-${R2_ACCOUNT_ID}.r2.dev`).replace(/\/$/, "");
      const uploaded = await uploadBase64ToR2(image_data, {
        accountId: R2_ACCOUNT_ID!,
        accessKeyId: R2_ACCESS_KEY_ID!,
        secretAccessKey: R2_SECRET_ACCESS_KEY!,
        bucket: R2_BUCKET!,
        publicBase,
      });
      if (!uploaded) {
        return res.status(500).json({ error: "Ошибка загрузки изображения. Попробуйте ещё раз." });
      }
      imageUrl = uploaded;
    } else if (image_data.startsWith("https://")) {
      imageUrl = image_data;
    } else {
      return res.status(400).json({ error: "image_data должно быть data URL или https URL" });
    }

    try {
      const r = await fetch(`${MESHY_API}/image-to-3d`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${MESHY_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ image_url: imageUrl, enable_pbr: true, should_remesh: true }),
      });
      if (!r.ok) {
        return res.status(502).json({ error: "Meshy API вернул ошибку. Попробуйте позже." });
      }
      const data = await r.json() as { result: string };
      tryInsert.run(ipH); // считаем только реально запущенные (оплаченные) генерации
      res.json({ task_id: data.result });
    } catch {
      res.status(502).json({ error: "Нет связи с Meshy API. Попробуйте позже." });
    }
  });

  // GET /api/ar/try-object/:task_id
  router.get("/ar/try-object/:task_id", tryPollLimiter, async (req, res) => {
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

  return router;
}
