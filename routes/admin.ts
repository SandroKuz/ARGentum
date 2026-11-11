import { Router } from "express";
import { randomBytes, randomUUID } from "crypto";
import { writeFile, mkdir, stat } from "fs/promises";
import { existsSync } from "fs";
import path from "path";
import multer from "multer";
import type { RouteDeps, AuthRequest } from "./_types.js";
import { askClaude } from "../lib/claude.js";
import { slugifyAscii } from "../lib/slug.js";
import { watermarkGlb } from "../lib/watermark-glb.js";
import { peekErrors } from "../lib/error-sink.js";
import { catalogCache, feedCache } from "../lib/cache.js";
import { invalidateShareCard } from "../lib/og-card.js";
import { VALID_CATEGORIES } from "../src/lib/categories.js";
import { isOwner } from "../lib/staff.js";

const adminGlbUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 32 * 1024 * 1024 },
});
function adminIsValidGlb(buf: Buffer): boolean {
  return buf.length >= 12 && buf[0] === 0x67 && buf[1] === 0x6C && buf[2] === 0x54 && buf[3] === 0x46;
}

const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent";

async function fetchGemini(apiKey: string, prompt: string): Promise<string> {
  const r = await fetch(`${GEMINI_URL}?key=${apiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.5, maxOutputTokens: 512 },
    }),
    signal: AbortSignal.timeout(12000),
  });
  if (!r.ok) throw new Error(`Gemini ${r.status}`);
  const data = await r.json() as { candidates: { content: { parts: { text: string }[] } }[] };
  return data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
}

export function adminRouter({ db, requirePermission, parseId, dbCount, GEMINI_API_KEY, ANTHROPIC_API_KEY }: RouteDeps) {
  const router = Router();

  router.get("/products", requirePermission("products"), (_req, res) => {
    const rows = db.prepare(`
      SELECT p.*, u.email as seller_email
      FROM products p LEFT JOIN users u ON u.id = p.seller_id
      ORDER BY p.created_at DESC
    `).all();
    res.json({ products: rows });
  });

  router.post("/products/:id/toggle", requirePermission("products"), (req: AuthRequest, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid product id" });
    if (!db.prepare("SELECT id FROM products WHERE id = ?").get(id)) {
      return res.status(404).json({ error: "Product not found" });
    }
    const is_active = req.body.is_active ? 1 : 0;
    db.prepare("UPDATE products SET is_active = ? WHERE id = ?").run(is_active, id);
    res.json({ ok: true });
  });

  // PATCH /api/admin/products/:id — админ редактирует поля товара
  // (name, description, price, category, model_url, thumbnail_url, dims).
  // НЕ трогает seller_id, created_at, is_active — это отдельные операции.
  router.patch("/products/:id", requirePermission("products"), (req: AuthRequest, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid product id" });
    if (!db.prepare("SELECT id FROM products WHERE id = ?").get(id)) {
      return res.status(404).json({ error: "Product not found" });
    }
    const body = req.body as Record<string, unknown>;
    const allowed = ["name", "description", "price", "category", "model_url", "thumbnail_url", "width_mm", "height_mm", "depth_mm"];
    const updates: string[] = [];
    const params: (string | number)[] = [];
    for (const k of allowed) {
      if (k in body && body[k] !== undefined && body[k] !== null && body[k] !== "") {
        updates.push(`${k} = ?`); // safe-sql-name: k whitelisted above
        params.push(body[k] as string | number);
      }
    }
    if (updates.length === 0) return res.status(400).json({ error: "Нет полей для обновления" });
    params.push(id);
    db.prepare(`UPDATE products SET ${updates.join(", ")} WHERE id = ?`).run(...params); // safe-sql-name
    invalidateShareCard(id);
    res.json({ ok: true });
  });

  // POST /api/admin/products — создание товара админом (как fallback,
  // если seller-cabinet недоступен или нужно завести демо-товар).
  router.post("/products", requirePermission("products"), (req: AuthRequest, res) => {
    const b = req.body as Record<string, unknown>;
    const name = String(b.name ?? "").trim();
    const category = String(b.category ?? "").trim();
    const price = Number(b.price ?? 0);
    const model_url = String(b.model_url ?? "").trim();
    if (!name || !category || !price || !model_url) {
      return res.status(400).json({ error: "Обязательные поля: name, category, price, model_url" });
    }
    const result = db.prepare(`
      INSERT INTO products (name, description, price, category, model_url, thumbnail_url, width_mm, height_mm, depth_mm, seller_id, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 1)
    `).run(
      name,
      String(b.description ?? ""),
      price,
      category,
      model_url,
      String(b.thumbnail_url ?? ""),
      Number(b.width_mm ?? 900),
      Number(b.height_mm ?? 2050),
      Number(b.depth_mm ?? 40),
    );
    res.json({ ok: true, id: result.lastInsertRowid });
  });

  // DELETE /api/admin/products/:id — hard delete. Используй с осторожностью —
  // прерывает реферальные ссылки, удаляет историю просмотров привязанную к товару.
  // Стандартный путь для модерации — POST /toggle (soft hide).
  router.delete("/products/:id", requirePermission("products"), (req: AuthRequest, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ error: "Invalid product id" });
    if (!db.prepare("SELECT id FROM products WHERE id = ?").get(id)) {
      return res.status(404).json({ error: "Product not found" });
    }
    db.prepare("DELETE FROM products WHERE id = ?").run(id);
    invalidateShareCard(id);
    res.json({ ok: true });
  });

  // GET /api/admin/diag/product/:id — почему карточка пустая / GLB не открывается.
  // Возвращает: запись в БД + наличие/размер файлов на диске + MIME через
  // nginx + проверка GLB-заголовка + список расширений gltf. Покажет ровно
  // почему Scene Viewer даёт белый экран (octet-stream MIME, DRACO без
  // поддержки, KTX2-текстуры, слишком большой файл, etc.)
  router.get("/diag/product/:id", requirePermission("products"), async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (!Number.isFinite(id) || id <= 0) return res.status(400).json({ error: "bad id" });

    const p = db.prepare(
      "SELECT id, name, category, model_url, thumbnail_url, is_active, seller_id, created_at FROM products WHERE id = ?",
    ).get(id) as { id: number; name: string; category: string; model_url: string | null; thumbnail_url: string | null; is_active: number; seller_id: number | null; created_at: string } | undefined;
    if (!p) return res.status(404).json({ error: "product not found in DB" });

    async function fileInfo(urlPath: string | null): Promise<Record<string, unknown>> {
      if (!urlPath) return { url: null, status: "not-set" };
      const fsPath = path.join(process.cwd(), "public", urlPath.replace(/^\//, ""));
      try {
        const st = await stat(fsPath);
        return { url: urlPath, fsPath, exists: true, size: st.size, mtime: st.mtime };
      } catch (e) {
        return { url: urlPath, fsPath, exists: false, error: (e as NodeJS.ErrnoException).code ?? (e as Error).message };
      }
    }

    // Scene Viewer ломается по 4 причинам: octet-stream MIME, DRACO/KTX2 без
    // поддержки, >50MB, битый GLB-header. Проверяем все 4.
    async function arDiag(urlPath: string | null): Promise<Record<string, unknown>> {
      if (!urlPath || !urlPath.endsWith(".glb")) return { status: "not-a-glb" };
      const fsPath = path.join(process.cwd(), "public", urlPath.replace(/^\//, ""));
      const result: Record<string, unknown> = {};
      try {
        const buf = await (await import("fs/promises")).readFile(fsPath);
        // 1. GLB magic: "glTF" в первых 4 байтах
        result.glb_magic_ok = buf.subarray(0, 4).toString() === "glTF";
        result.glb_version = buf.readUInt32LE(4);
        result.file_size_mb = +(buf.length / 1024 / 1024).toFixed(2);
        result.scene_viewer_size_ok = buf.length < 50 * 1024 * 1024;
        // 2. JSON-chunk: extensionsUsed/extensionsRequired
        const jsonChunkLen = buf.readUInt32LE(12);
        const json = JSON.parse(buf.subarray(20, 20 + jsonChunkLen).toString("utf-8")) as {
          extensionsUsed?: string[]; extensionsRequired?: string[];
        };
        result.extensions_used = json.extensionsUsed ?? [];
        result.extensions_required = json.extensionsRequired ?? [];
        // 3. Какие из них Scene Viewer НЕ поддерживает (полный список не публикуется,
        //    но эти — частые причины белого экрана).
        const PROBLEMATIC = ["EXT_texture_webp", "KHR_texture_basisu", "KHR_mesh_quantization", "KHR_draco_mesh_compression", "EXT_meshopt_compression"];
        const found = [...(json.extensionsUsed ?? []), ...(json.extensionsRequired ?? [])];
        result.problematic_extensions = found.filter(e => PROBLEMATIC.includes(e));
      } catch (e) { result.parse_error = (e as Error).message; }

      // 4. MIME от nginx (через self-fetch)
      const appUrl = process.env.APP_URL || "https://ardesign.by";
      try {
        const r = await fetch(`${appUrl}${urlPath}`, { method: "HEAD", signal: AbortSignal.timeout(5000) });
        result.nginx_status = r.status;
        result.nginx_content_type = r.headers.get("content-type");
        result.nginx_mime_ok = (r.headers.get("content-type") || "").startsWith("model/gltf-binary");
      } catch (e) { result.nginx_fetch_error = (e as Error).message; }

      return result;
    }

    res.json({
      product: p,
      model_file: await fileInfo(p.model_url),
      thumbnail_file: await fileInfo(p.thumbnail_url),
      ar_diag: await arDiag(p.model_url),
      cwd: process.cwd(),
      hint: "AR белый экран = одна из 4 причин в ar_diag: " +
        "(а) nginx_mime_ok=false → MIME octet-stream вместо model/gltf-binary; " +
        "(б) scene_viewer_size_ok=false → файл >50МБ; " +
        "(в) problematic_extensions не пуст → DRACO/KTX2/meshopt не поддерживаются Scene Viewer; " +
        "(г) glb_magic_ok=false → битый файл.",
    });
  });

  // POST /api/admin/users/merge — слить 2 user-записи в одну.
  // Body: { keepId: <id-главного>, mergeId: <id-который-удалить> }
  // Все товары, заявки, AR-просмотры, push-подписки, рефералы mergeId
  // переходят на keepId. У keepId переносится telegram_id если у него
  // ещё нет. mergeId удаляется. ИДЕМПОТЕНТНО: повторный вызов = no-op.
  // Закрывает «у меня два аккаунта: email + telegram, объедини».
  router.post("/users/merge", requirePermission("sellers"), (req: AuthRequest, res) => {
    const keepId = Number((req.body as { keepId?: number }).keepId);
    const mergeId = Number((req.body as { mergeId?: number }).mergeId);
    if (!keepId || !mergeId || keepId === mergeId) {
      return res.status(400).json({ error: "keepId и mergeId обязательны и должны различаться" });
    }
    const keep = db.prepare("SELECT id, email, telegram_id, role FROM users WHERE id = ?").get(keepId) as { id?: number; email?: string; telegram_id?: number; role?: string } | undefined;
    const merge = db.prepare("SELECT id, email, telegram_id FROM users WHERE id = ?").get(mergeId) as { id?: number; email?: string; telegram_id?: number } | undefined;
    if (!keep || !merge) return res.status(404).json({ error: "user не найден" });
    // Права помощников: владельца нельзя слить/удалить; админов трогает только владелец.
    const mergeFull = db.prepare("SELECT id, email, role, is_owner, telegram_id FROM users WHERE id = ?").get(mergeId) as Parameters<typeof isOwner>[0];
    const keepFull = db.prepare("SELECT id, email, role, is_owner, telegram_id FROM users WHERE id = ?").get(keepId) as Parameters<typeof isOwner>[0];
    if (isOwner(mergeFull)) return res.status(403).json({ error: "Владельца нельзя слить" });
    if (!isOwner(req.user as Parameters<typeof isOwner>[0]) && (keep.role === "admin" || (mergeFull?.role === "admin"))) {
      return res.status(403).json({ error: "Администраторов объединяет только владелец" });
    }
    void keepFull;

    const moved: Record<string, number> = {};
    const tx = db.transaction(() => {
      // Если у keep ещё нет telegram_id, переносим с merge.
      if (!keep.telegram_id && merge.telegram_id) {
        db.prepare("UPDATE users SET telegram_id = ? WHERE id = ?").run(merge.telegram_id, keepId);
      }
      // Переносим всё что ссылается на user_id / seller_id mergeId.
      // Перечень таблиц — те, что есть в schema (server.ts). Безопасный
      // паттерн: UPDATE OR IGNORE для UNIQUE-таблиц (push_subscriptions),
      // обычный UPDATE для остальных.
      for (const [table, col] of [
        ["products", "seller_id"], ["inquiries", "seller_id"], ["referral_links", "seller_id"],
        ["ar_views", "user_id"], ["wishlist", "user_id"], ["sessions", "user_id"],
        ["reviews", "user_id"], ["votes", "user_id"], ["audit_log", "user_id"],
      ] as const) {
        try {
          const r = db.prepare(`UPDATE ${table} SET ${col} = ? WHERE ${col} = ?`).run(keepId, mergeId);
          if (r.changes) moved[`${table}.${col}`] = r.changes;
        } catch (e) { moved[`${table}.${col}_err`] = 0; void e; }
      }
      // push_subscriptions имеет UNIQUE(user_id, endpoint) — fail-safe.
      try {
        db.prepare("UPDATE OR IGNORE push_subscriptions SET user_id = ? WHERE user_id = ?").run(keepId, mergeId);
        db.prepare("DELETE FROM push_subscriptions WHERE user_id = ?").run(mergeId);
      } catch { /* table may not exist */ }
      // Удаляем merge user.
      db.prepare("DELETE FROM users WHERE id = ?").run(mergeId);
    });
    tx();
    res.json({ ok: true, kept: { id: keepId, email: keep.email }, merged_from: mergeId, moved });
  });

  // GET /api/admin/users — список всех с агрегатами + аналитика по продавцам:
  // последний вход (из журнала login), статус подписки (plan_ends_at), оплаты
  // (payment_orders). «Аналитика по продавцам» из фидбека: телефоны/дата/
  // оплата/last_login. Телефон достаётся на клиенте из синтетического email
  // tel-<digits>@phone.local (телефонные аккаунты).
  router.get("/users", requirePermission("sellers"), (_req, res) => {
    const rows = db.prepare(`
      SELECT u.id, u.email, u.role, u.plan, u.plan_ends_at,
             u.telegram_id, u.telegram_username, u.created_at,
             (SELECT COUNT(*) FROM products WHERE seller_id = u.id) as products_count,
             (SELECT COUNT(*) FROM inquiries WHERE seller_id = u.id) as inquiries_count,
             (SELECT MAX(created_at) FROM audit_log WHERE user_id = u.id AND action = 'login') as last_login,
             (SELECT MAX(paid_at) FROM payment_orders WHERE user_id = u.id AND status = 'paid') as last_payment_at,
             (SELECT COALESCE(SUM(amount), 0) FROM payment_orders WHERE user_id = u.id AND status = 'paid') as paid_total_kopecks
      FROM users u
      ORDER BY u.created_at DESC
    `).all();
    res.json(rows);
  });

  // GET /api/admin/diag/errors — содержимое error-sink буфера (что попадёт в
  // следующий Telegram-дайджест от агента error-reporter). Не очищает.
  router.get("/diag/errors", requirePermission("security"), (_req, res) => {
    res.json({ count: peekErrors().length, errors: peekErrors() });
  });

  // GET /api/admin/diag/telegram-login — почему «кнопка есть, не работает».
  // Проверяет: задан ли VITE_TG_BOT_USERNAME, существует ли бот через getMe,
  // и через getWebhookInfo показывает текущий webhook url. По этим данным
  // видно: правильно ли указан domain в @BotFather (косвенно — webhook
  // должен быть на ardesign.by), валиден ли токен, доступен ли бот.
  router.get("/diag/telegram-login", requirePermission("security"), async (_req, res) => {
    const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN ?? "";
    const VITE_BOT = process.env.VITE_TG_BOT_USERNAME ?? "";
    const APP_URL = process.env.APP_URL ?? "";
    if (!BOT_TOKEN) return res.json({ ok: false, error: "TELEGRAM_BOT_TOKEN не задан в .env.production" });
    if (!VITE_BOT) return res.json({ ok: false, error: "VITE_TG_BOT_USERNAME не задан в .env.production — фронт не покажет таб 'Telegram'" });
    try {
      const me = await (await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getMe`, { signal: AbortSignal.timeout(5000) })).json();
      const wh = await (await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getWebhookInfo`, { signal: AbortSignal.timeout(5000) })).json();
      res.json({
        env: { VITE_TG_BOT_USERNAME: VITE_BOT, APP_URL, has_token: true },
        getMe: me,
        webhookInfo: wh,
        hint: "Если getMe.result.username не совпадает с VITE_TG_BOT_USERNAME — фронт грузит виджет для другого бота. " +
          "Если webhookInfo.result.url не содержит APP_URL — обновите webhook (рестарт сервиса). " +
          "Если кнопка «Telegram» рендерится но при клике пусто — domain в @BotFather: /setdomain → " + VITE_BOT + " → " + (APP_URL.replace(/^https?:\/\//, "") || "ardesign.by"),
      });
    } catch (e) { res.json({ ok: false, error: (e as Error).message }); }
  });

  // GET /api/admin/diag/import?url=... — рентген импорта. Показывает РОВНО что
  // и как достаётся со страницы: запустился ли Playwright (и ошибка если нет),
  // длина HTML raw-fetch vs rendered, найденные JSON-LD типы, OG-теги, сколько
  // ссылок-на-товары видит парсер каталога, и результат parseStructuredData.
  // Это инструмент чтобы строить парсер каталога по фактам, а не гадать.
  router.get("/diag/import", requirePermission("content"), async (req, res) => {
    const url = String(req.query.url ?? "");
    if (!/^https?:\/\//i.test(url)) return res.status(400).json({ error: "url query param обязателен (http/https)" });

    const { parseStructuredData, findProductLinks } = await import("./import.js");
    const result: Record<string, unknown> = { url };

    // 1) Playwright — пробуем рендер, явно ловим ошибку запуска.
    let renderedHtml = "";
    try {
      const { fetchRenderedHtml } = await import("../lib/render-html.js");
      const r = await fetchRenderedHtml(url);
      if (r) { renderedHtml = r.html; result.playwright = { ok: true, html_len: r.html.length, best_image: r.bestImage }; }
      else result.playwright = { ok: false, reason: "вернул null (Chromium не запустился — см. journalctl | grep 'failed to launch')" };
    } catch (e) { result.playwright = { ok: false, error: (e as Error).message }; }

    // 2) Raw fetch с Chrome UA.
    let rawHtml = "";
    try {
      const r = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36" },
        signal: AbortSignal.timeout(10000),
      });
      rawHtml = r.ok ? await r.text() : "";
      result.raw_fetch = { status: r.status, html_len: rawHtml.length };
    } catch (e) { result.raw_fetch = { error: (e as Error).message }; }

    const html = renderedHtml || rawHtml;

    // 3) JSON-LD блоки и их @type.
    const ldTypes: string[] = [];
    for (const m of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
      try {
        const ld = JSON.parse(m[1].trim()) as Record<string, unknown> | Record<string, unknown>[];
        const nodes = Array.isArray(ld) ? ld : [ld];
        for (const n of nodes) {
          const t = (n as Record<string, unknown>)["@type"];
          if (t) ldTypes.push(String(t));
          const g = (n as Record<string, unknown>)["@graph"];
          if (Array.isArray(g)) for (const gn of g) { const gt = (gn as Record<string, unknown>)["@type"]; if (gt) ldTypes.push(String(gt)); }
        }
      } catch { ldTypes.push("(невалидный JSON-LD)"); }
    }
    result.json_ld_types = ldTypes;

    // 4) OG-теги.
    const og: Record<string, string> = {};
    for (const prop of ["og:title", "og:image", "og:description", "product:price:amount"]) {
      const m = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${prop.replace(/[:]/g, "\\$&")}["'][^>]+content=["']([^"']+)["']`, "i"));
      if (m) og[prop] = m[1].slice(0, 120);
    }
    result.og_tags = og;

    // 5) Tilda-маркеры (частый конструктор у белорусских магазинов).
    result.tilda_detected = /t-store|t-rec|tilda/i.test(html);
    result.tilda_snippets = (html.match(/t-store__product/gi) || []).length;

    // 6) Парсер товара + парсер каталога.
    result.extracted_product = parseStructuredData(html, url);
    const links = findProductLinks(html, url, 60);
    result.catalog_product_links = { count: links.length, sample: links.slice(0, 12) };

    result.hint = "Если catalog_product_links.count>0 → каталог-импорт реален. " +
      "Если extracted_product.name+image заполнены → single-import работает. " +
      "Если оба пусты, а tilda_detected=true → нужен Tilda-специфичный парсер (data-атрибуты сниппетов). " +
      "Если playwright.ok=false → Chromium не стартует под systemd (нужен фикс сервиса).";
    res.json(result);
  });

  // GET /api/admin/diag/seo — проверка verification-метатегов Yandex/Google.
  // Теперь они инжектятся СЕРВЕРНО из process.env (server.ts SEO shell), а не
  // через JS или Vite-сборку. Этот эндпоинт делает self-request на «/» и
  // грепает фактически отданный HTML — ровно то, что увидит краулер.
  router.get("/diag/seo", requirePermission("content"), async (_req, res) => {
    const appUrl = process.env.APP_URL || "http://127.0.0.1:3000";
    let servedHtml = "";
    let fetchErr = "";
    try {
      const r = await fetch(`${appUrl}/`, {
        headers: { "User-Agent": "ARDesign-SEO-Diag" },
        signal: AbortSignal.timeout(5000),
      });
      servedHtml = await r.text();
    } catch (e) { fetchErr = (e as Error).message; }

    const yandexInHtml = /<meta\s+name="yandex-verification"\s+content="([^"]*)"/i.exec(servedHtml)?.[1] ?? null;
    const googleInHtml = /<meta\s+name="google-site-verification"\s+content="([^"]*)"/i.exec(servedHtml)?.[1] ?? null;

    res.json({
      env: {
        VITE_YANDEX_VERIFY: process.env.VITE_YANDEX_VERIFY ?? null,
        VITE_GOOGLE_VERIFY: process.env.VITE_GOOGLE_VERIFY ?? null,
        APP_URL: process.env.APP_URL ?? null,
      },
      served_html_meta: {
        yandex: yandexInHtml ?? "(нет тега в выдаче)",
        google: googleInHtml ?? "(нет тега в выдаче)",
      },
      fetch_error: fetchErr || null,
      hint: "Теги инжектятся серверно из process.env при старте процесса. Если в env есть, а в served_html_meta «нет тега» — нужен `systemctl restart ardesign` (процесс читает env на старте). Краулер Yandex/Google увидит ровно served_html_meta.",
    });
  });

  // GET /api/admin/telegram-test — диагностика Telegram-интеграции.
  // Открой эту URL в браузере (когда залогинен как админ) — вернёт raw-ответ
  // от Telegram API. Поможет понять что не так: 401 → токен битый;
  // 'chat not found' → не тот CHAT_ID; 'forbidden' → бот не админ канала.
  router.get("/telegram-test", requirePermission("security"), async (_req, res) => {
    const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN ?? "";
    const CHAT_ID   = process.env.TELEGRAM_CHAT_ID   ?? "";
    if (!BOT_TOKEN) return res.json({ ok: false, error: "TELEGRAM_BOT_TOKEN не задан в .env.production" });
    if (!CHAT_ID)   return res.json({ ok: false, error: "TELEGRAM_CHAT_ID не задан в .env.production" });

    // Маска для дебага — не светим полный токен в логи/ответ
    const tokenMask = BOT_TOKEN.length >= 10
      ? `${BOT_TOKEN.slice(0, 12)}…${BOT_TOKEN.slice(-4)}`
      : "<too short>";
    const tokenLooksValid = /^\d+:[A-Za-z0-9_-]{30,}$/.test(BOT_TOKEN);

    try {
      // 1. Проверяем сам токен через getMe
      const meResp = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getMe`, {
        signal: AbortSignal.timeout(5000),
      });
      const meBody = await meResp.json().catch(() => ({ raw: "parse-error" })) as Record<string, unknown>;

      // 2. Пробуем отправить тестовое сообщение
      const sendResp = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: CHAT_ID,
          text: "✅ <b>ARdesign — тестовое сообщение</b>\nЕсли видишь это — Telegram-интеграция работает.",
          parse_mode: "HTML",
        }),
        signal: AbortSignal.timeout(5000),
      });
      const sendBody = await sendResp.json().catch(() => ({ raw: "parse-error" })) as Record<string, unknown>;

      res.json({
        debug: {
          tokenMask,
          tokenLooksValid,
          chatId: CHAT_ID,
          chatIdLooksLikeChannel: CHAT_ID.startsWith("-100"),
        },
        getMe: {
          httpStatus: meResp.status,
          body: meBody,
        },
        sendMessage: {
          httpStatus: sendResp.status,
          body: sendBody,
        },
        hint: !tokenLooksValid
          ? "Токен не похож на правильный формат. Ожидается '<digits>:<30+ symbols>'. Скопируй из @BotFather → /mybots → Design_AR_bot → API Token. Без угловых скобок < >."
          : !CHAT_ID.startsWith("-100") && CHAT_ID !== "1004234099163"
            ? "CHAT_ID для канала обычно начинается с '-100…'. Для приватного чата с тобой — положительное число. Получить chat_id своего канала: переслать любое сообщение из канала боту @userinfobot."
            : "Если getMe.ok=true, а sendMessage.ok=false с 'chat not found' — добавь бота в канал как администратора с правом 'публикация сообщений'.",
      });
    } catch (e) {
      res.json({ ok: false, error: "Network error: " + (e as Error).message });
    }
  });

  router.get("/stats", requirePermission("analytics"), (_req, res) => {
    res.json({
      total_products:  dbCount("SELECT count(*) as c FROM products"),
      active_products: dbCount("SELECT count(*) as c FROM products WHERE is_active=1"),
      total_users:     dbCount("SELECT count(*) as c FROM users"),
      sellers:         dbCount("SELECT count(*) as c FROM users WHERE role='seller'"),
      ar_views_today:  dbCount("SELECT count(*) as c FROM ar_views WHERE date(created_at) = date('now')"),
      reviews_total:   dbCount("SELECT count(*) as c FROM reviews"),
    });
  });

  // GET /api/admin/analytics?period=7d|30d|90d — платформенная аналитика.
  // Только агрегаты (без покупателей). Окно = N календарных дней включая сегодня,
  // одинаково для воронки, графика и заявок — суммы по дням сходятся с итогами.
  // Воронка — funnel_events (уникальные сессии в день); топы «по заявкам» и блок
  // конверсии — таблица inquiries.
  router.get("/analytics", requirePermission("analytics"), (req, res) => {
    const PERIODS: Record<string, number> = { "7d": 7, "30d": 30, "90d": 90 };
    const period = req.query.period === undefined ? "30d" : String(req.query.period);
    const days = Object.prototype.hasOwnProperty.call(PERIODS, period) ? PERIODS[period] : 0;
    if (!days) return res.status(400).json({ error: "period must be 7d, 30d or 90d" });
    const back = days - 1;

    type Step = "view" | "ar_start" | "placed" | "inquiry";
    const zero = () => ({ view: 0, ar_start: 0, placed: 0, inquiry: 0 });
    const totals = zero();
    const bySource: Record<string, ReturnType<typeof zero>> = { web: zero(), qr: zero(), embed: zero() };
    const srcRows = db.prepare(`
      SELECT source, step, count(*) AS c FROM funnel_events
      WHERE day >= date('now', '-' || ? || ' days')
      GROUP BY source, step
    `).all(back) as { source: string; step: Step; c: number }[];
    for (const r of srcRows) { totals[r.step] += r.c; bySource[r.source][r.step] += r.c; }

    // Ряд по дням с нулями для пустых дней (дни в UTC, как date('now') в SQLite).
    const dayRows = db.prepare(`
      SELECT day, step, count(*) AS c FROM funnel_events
      WHERE day >= date('now', '-' || ? || ' days')
      GROUP BY day, step
    `).all(back) as { day: string; step: Step; c: number }[];
    const byDay = new Map<string, ReturnType<typeof zero>>();
    for (const r of dayRows) {
      const d = byDay.get(r.day) ?? zero();
      d[r.step] += r.c; byDay.set(r.day, d);
    }
    const daily: { day: string; view: number; ar_start: number; inquiry: number }[] = [];
    for (let i = back; i >= 0; i--) {
      const day = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
      const d = byDay.get(day) ?? zero();
      daily.push({ day, view: d.view, ar_start: d.ar_start, inquiry: d.inquiry });
    }

    const productsAr = db.prepare(`
      SELECT p.id, p.name, coalesce(u.display_name, 'Продавец #' || u.id) AS seller_name, count(*) AS n
      FROM funnel_events fe JOIN products p ON p.id = fe.product_id LEFT JOIN users u ON u.id = p.seller_id
      WHERE fe.step = 'ar_start' AND fe.day >= date('now', '-' || ? || ' days')
      GROUP BY p.id ORDER BY n DESC, p.id ASC LIMIT 10
    `).all(back);
    const sellersAr = db.prepare(`
      SELECT u.id, coalesce(u.display_name, 'Продавец #' || u.id) AS name, count(DISTINCT p.id) AS products, count(*) AS n
      FROM funnel_events fe JOIN products p ON p.id = fe.product_id JOIN users u ON u.id = p.seller_id
      WHERE fe.step = 'ar_start' AND fe.day >= date('now', '-' || ? || ' days')
      GROUP BY u.id ORDER BY n DESC, u.id ASC LIMIT 10
    `).all(back);
    const productsInq = db.prepare(`
      SELECT p.id, p.name, coalesce(u.display_name, 'Продавец #' || u.id) AS seller_name, count(*) AS n
      FROM inquiries i JOIN products p ON p.id = i.product_id LEFT JOIN users u ON u.id = p.seller_id
      WHERE date(i.created_at) >= date('now', '-' || ? || ' days')
      GROUP BY p.id ORDER BY n DESC, p.id ASC LIMIT 10
    `).all(back);
    const sellersInq = db.prepare(`
      SELECT u.id, coalesce(u.display_name, 'Продавец #' || u.id) AS name, count(DISTINCT p.id) AS products, count(*) AS n
      FROM inquiries i JOIN products p ON p.id = i.product_id JOIN users u ON u.id = p.seller_id
      WHERE date(i.created_at) >= date('now', '-' || ? || ' days')
      GROUP BY u.id ORDER BY n DESC, u.id ASC LIMIT 10
    `).all(back);

    const inq = db.prepare(`
      SELECT count(*) AS total, coalesce(sum(converted = 1), 0) AS converted FROM inquiries
      WHERE date(created_at) >= date('now', '-' || ? || ' days')
    `).get(back) as { total: number; converted: number };
    const activeSellers = dbCount("SELECT count(DISTINCT seller_id) AS c FROM products WHERE is_active = 1 AND seller_id IS NOT NULL");
    const activeProducts = dbCount("SELECT count(*) AS c FROM products WHERE is_active = 1");

    res.json({
      period, days, totals, by_source: bySource, daily,
      top: { products_ar: productsAr, products_inquiries: productsInq, sellers_ar: sellersAr, sellers_inquiries: sellersInq },
      inquiries: inq,
      active_sellers: activeSellers, active_products: activeProducts,
    });
  });

  // GET /api/admin/stats/overview— агрегированная сводка для главного экрана дашборда
  router.get("/stats/overview", requirePermission("analytics"), (_req, res) => {
    const totalUsers     = dbCount("SELECT count(*) as c FROM users");
    const sellers        = dbCount("SELECT count(*) as c FROM users WHERE role='seller'");
    const totalProducts  = dbCount("SELECT count(*) as c FROM products");
    const activeProducts = dbCount("SELECT count(*) as c FROM products WHERE is_active=1");
    const inquiriesTotal = dbCount("SELECT count(*) as c FROM inquiries");

    // AR просмотры за все время
    const arViewsTotal = dbCount("SELECT count(*) as c FROM ar_views");

    // AR просмотры за последние 7 дней
    const arViews7d = dbCount(
      "SELECT count(*) as c FROM ar_views WHERE created_at >= datetime('now', '-7 days')"
    );

    // Заявки за последние 7 дней
    const inquiries7d = dbCount(
      "SELECT count(*) as c FROM inquiries WHERE created_at >= datetime('now', '-7 days')"
    );

    // Выручка за последние 7 дней (сумма оплаченных заказов в копейках → BYN)
    const revenueRow = db.prepare(
      "SELECT coalesce(sum(amount), 0) as s FROM payment_orders WHERE status='paid' AND paid_at >= datetime('now', '-7 days')"
    ).get() as { s: number };
    // amount хранится в копейках: делим на 100 для BYN
    const revenueByn7d = Number((revenueRow.s / 100).toFixed(2));

    // Общая сумма оплаченных заказов
    const paidOrdersTotal = dbCount("SELECT count(*) as c FROM payment_orders WHERE status='paid'");

    res.json({
      total_users:      totalUsers,
      sellers,
      total_products:   totalProducts,
      active_products:  activeProducts,
      inquiries_total:  inquiriesTotal,
      ar_views_total:   arViewsTotal,
      ar_views_7d:      arViews7d,
      inquiries_7d:     inquiries7d,
      revenue_byn_7d:   revenueByn7d,
      paid_orders_total: paidOrdersTotal,
    });
  });

  // GET /api/admin/stats/timeline?days=30 — ежедневные серии для графика активности
  router.get("/stats/timeline", requirePermission("analytics"), (req, res) => {
    const days = Math.min(90, Math.max(7, Number(req.query.days) || 30));

    // Готовим даты за последние N дней как опорную сетку через CTE
    // (SQLite не имеет встроенного generate_series — используем рекурсивный CTE)
    const rows = db.prepare(`
      WITH RECURSIVE dates(day) AS (
        SELECT date('now', ? || ' days')
        UNION ALL
        SELECT date(day, '+1 day') FROM dates WHERE day < date('now')
      )
      SELECT
        dates.day,
        count(DISTINCT u.id)   AS new_users,
        count(DISTINCT p.id)   AS new_products,
        count(DISTINCT av.id)  AS ar_views,
        count(DISTINCT inq.id) AS inquiries
      FROM dates
      LEFT JOIN users    u   ON date(u.created_at)  = dates.day
      LEFT JOIN products p   ON date(p.created_at)  = dates.day
      LEFT JOIN ar_views av  ON date(av.created_at) = dates.day
      LEFT JOIN inquiries inq ON date(inq.created_at) = dates.day
      GROUP BY dates.day
      ORDER BY dates.day ASC
    `).all(`-${days - 1}`) as { day: string; new_users: number; new_products: number; ar_views: number; inquiries: number }[];

    res.json(rows);
  });

  // GET /api/admin/stats/top-sellers?limit=10 — топ продавцов по AR просмотрам
  router.get("/stats/top-sellers", requirePermission("analytics"), (req, res) => {
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));

    const rows = db.prepare(`
      SELECT
        u.id,
        u.email,
        coalesce(u.display_name, u.email) AS display_name,
        count(DISTINCT p.id) AS products,
        count(DISTINCT av.id) AS views_7d,
        count(DISTINCT inq.id) AS inquiries_7d,
        count(DISTINCT CASE WHEN inq.converted = 1 THEN inq.id END) AS converted_7d
      FROM users u
      INNER JOIN products p ON p.seller_id = u.id AND p.is_active = 1
      LEFT JOIN ar_views av
        ON av.model_id = p.id
        AND av.created_at >= datetime('now', '-7 days')
      LEFT JOIN inquiries inq
        ON inq.seller_id = u.id
        AND inq.created_at >= datetime('now', '-7 days')
      WHERE u.role = 'seller'
      GROUP BY u.id
      ORDER BY views_7d DESC
      LIMIT ?
    `).all(limit) as {
      id: number; email: string; display_name: string;
      products: number; views_7d: number; inquiries_7d: number; converted_7d: number;
    }[];

    // Вычисляем процент конверсии на сервере (inquiries_7d→converted_7d)
    const result = rows.map(r => ({
      ...r,
      conversion_pct: r.inquiries_7d > 0
        ? Math.round((r.converted_7d / r.inquiries_7d) * 100)
        : 0,
    }));

    res.json(result);
  });

  // GET /api/admin/stats/recent?limit=20 — последние события: регистрации, заявки, платежи
  router.get("/stats/recent", requirePermission("analytics"), (req, res) => {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));

    // Последние пользователи
    const recentUsers = db.prepare(`
      SELECT id, email, coalesce(display_name, email) AS display_name,
             role, created_at
      FROM users
      ORDER BY created_at DESC
      LIMIT ?
    `).all(limit) as { id: number; email: string; display_name: string; role: string; created_at: string }[];

    // Последние заявки с именем продукта
    const recentInquiries = db.prepare(`
      SELECT inq.id, inq.buyer_name, inq.buyer_contact, inq.created_at,
             p.name AS product_name, u.email AS seller_email
      FROM inquiries inq
      LEFT JOIN products p ON p.id = inq.product_id
      LEFT JOIN users u ON u.id = inq.seller_id
      ORDER BY inq.created_at DESC
      LIMIT ?
    `).all(limit) as {
      id: number; buyer_name: string | null; buyer_contact: string | null;
      created_at: string; product_name: string | null; seller_email: string | null;
    }[];

    // Последние оплаченные заказы
    const recentPayments = db.prepare(`
      SELECT po.id, po.kind, po.amount, po.currency, po.paid_at,
             u.email AS user_email
      FROM payment_orders po
      INNER JOIN users u ON u.id = po.user_id
      WHERE po.status = 'paid'
      ORDER BY po.paid_at DESC
      LIMIT ?
    `).all(limit) as {
      id: string; kind: string; amount: number; currency: string;
      paid_at: string; user_email: string;
    }[];

    res.json({
      users:     recentUsers,
      inquiries: recentInquiries,
      payments:  recentPayments,
    });
  });

  // GET /api/admin/audit?action=&user_id=&since=&q=&limit=
  // Журнал действий с фильтрами + email юзера join'ом. Закрывает: «кто
  // удалил/изменил товар, во сколько» (фидбек «чтоб не было споров»).
  router.get("/audit", requirePermission("security"), (req, res) => {
    const action  = typeof req.query.action === "string" ? req.query.action : null;
    const userId  = req.query.user_id ? Number(req.query.user_id) : null;
    const since   = typeof req.query.since === "string" ? req.query.since : null;
    const q       = typeof req.query.q === "string" ? `%${req.query.q}%` : null;
    const limit   = Math.min(500, Number(req.query.limit) || 100);

    const where: string[] = [];
    const params: unknown[] = [];
    if (action) { where.push("a.action = ?"); params.push(action); }
    if (userId) { where.push("a.user_id = ?"); params.push(userId); }
    if (since)  { where.push("a.created_at >= ?"); params.push(since); }
    if (q)      { where.push("(a.action LIKE ? OR a.target LIKE ? OR u.email LIKE ?)"); params.push(q, q, q); }
    const sql = `
      SELECT a.id, a.created_at, a.action, a.target, a.ip, a.user_id,
             u.email as user_email, u.role as user_role
      FROM audit_log a
      LEFT JOIN users u ON u.id = a.user_id
      ${where.length ? "WHERE " + where.join(" AND ") : ""}
      ORDER BY a.created_at DESC
      LIMIT ?`;
    params.push(limit);
    res.json(db.prepare(sql).all(...params));
  });

  // GET /api/admin/audit/actions — все уникальные значения action для фильтра.
  router.get("/audit/actions", requirePermission("security"), (_req, res) => {
    const rows = db.prepare("SELECT action, COUNT(*) as count FROM audit_log GROUP BY action ORDER BY count DESC").all();
    res.json(rows);
  });

  // PATCH /api/admin/users/:id  body: { role?, plan?, banned? }
  // Меняет роль (user/seller/admin), план (free/pro), блокирует. Все
  // изменения audit'ятся (видны в /audit).
  router.patch("/users/:id", requirePermission("sellers"), (req: AuthRequest, res) => {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ error: "bad id" });
    const target = db.prepare("SELECT id, email, role, is_owner, telegram_id FROM users WHERE id = ?").get(id) as { id?: number; email?: string; role?: string; is_owner?: number; telegram_id?: number } | undefined;
    if (!target) return res.status(404).json({ error: "не найден" });
    // Помощник с правом «sellers» не может ни трогать администраторов/владельца,
    // ни назначать admin (это делает только владелец, в т.ч. через /staff).
    if (!isOwner(req.user as Parameters<typeof isOwner>[0])) {
      if (target.role === "admin") return res.status(403).json({ error: "Администраторов меняет только владелец" });
      if (req.body.role === "admin") return res.status(403).json({ error: "Назначать администраторов может только владелец (раздел «Команда»)" });
    } else if (id !== req.user!.id && isOwner({ ...target, role: "admin" } as Parameters<typeof isOwner>[0]) && req.body.role) {
      return res.status(403).json({ error: "Владельца менять нельзя" });
    }
    if (id === req.user!.id && req.body.role && req.body.role !== "admin") {
      return res.status(400).json({ error: "Нельзя снять с себя admin (другой админ это сделает)" });
    }
    const updates: string[] = [];
    const params: unknown[] = [];
    if (req.body.role && ["user", "seller", "admin"].includes(req.body.role)) {
      updates.push("role = ?"); params.push(req.body.role);
    }
    if (req.body.plan && ["free", "pro"].includes(req.body.plan)) {
      updates.push("plan = ?"); params.push(req.body.plan);
    }
    if (typeof req.body.plan_ends_at === "string" || req.body.plan_ends_at === null) {
      updates.push("plan_ends_at = ?"); params.push(req.body.plan_ends_at);
    }
    if (!updates.length) return res.status(400).json({ error: "nothing to update" });
    params.push(id);
    db.prepare(`UPDATE users SET ${updates.join(", ")} WHERE id = ?`).run(...params);
    try {
      db.prepare("INSERT INTO audit_log (user_id, action, target, ip) VALUES (?, ?, ?, ?)").run(
        req.user!.id, "admin_user_update", `${target.email}: ${JSON.stringify(req.body)}`, req.ip ?? null,
      );
    } catch { /* legacy schema */ }
    res.json({ ok: true });
  });

  // GET /api/admin/inquiries — заявки покупателей по ВСЕМ продавцам (право inquiries).
  router.get("/inquiries", requirePermission("inquiries"), (_req, res) => {
    const rows = db.prepare(`
      SELECT i.id, i.buyer_name, i.buyer_contact, i.message, i.converted, i.created_at,
             p.name AS product_name, p.id AS product_id, u.email AS seller_email
      FROM inquiries i
      LEFT JOIN products p ON p.id = i.product_id
      LEFT JOIN users u ON u.id = i.seller_id
      ORDER BY i.created_at DESC, i.id DESC
      LIMIT 200
    `).all();
    res.json(rows);
  });

  // ── Invite codes (seller_invites) — список + генерация + отзыв ──
  router.get("/invites", requirePermission("invites"), (_req, res) => {
    const rows = db.prepare(`
      SELECT s.id, s.code, s.trial_days, s.max_uses, s.used_count, s.note,
             s.expires_at, s.created_at,
             u.email as created_by_email
      FROM seller_invites s
      LEFT JOIN users u ON u.id = s.created_by
      ORDER BY s.created_at DESC
    `).all();
    res.json(rows);
  });

  router.post("/invites", requirePermission("invites"), async (req: AuthRequest, res) => {
    const trial = Math.max(1, Math.min(365, Number(req.body?.trial_days) || 30));
    const maxUses = Math.max(1, Math.min(100, Number(req.body?.max_uses) || 1));
    const note = typeof req.body?.note === "string" ? req.body.note.slice(0, 200) : null;
    const expiresDays = Math.max(1, Math.min(365, Number(req.body?.expires_days) || 90));
    const { randomBytes } = await import("crypto");
    const code = randomBytes(4).toString("hex").toUpperCase();
    db.prepare(`
      INSERT INTO seller_invites (code, trial_days, max_uses, note, created_by, expires_at)
      VALUES (?, ?, ?, ?, ?, datetime('now', '+' || ? || ' days'))
    `).run(code, trial, maxUses, note, req.user!.id, expiresDays);
    const appUrl = process.env.APP_URL || "https://ardesign.by";
    res.json({ ok: true, code, url: `${appUrl}/register?invite=${code}` });
  });

  router.delete("/invites/:id", requirePermission("invites"), (req: AuthRequest, res) => {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ error: "bad id" });
    db.prepare("DELETE FROM seller_invites WHERE id = ?").run(id);
    try {
      db.prepare("INSERT INTO audit_log (user_id, action, target, ip) VALUES (?, ?, ?, ?)").run(
        req.user!.id, "invite_revoked", String(id), req.ip ?? null,
      );
    } catch { /* legacy */ }
    res.json({ ok: true });
  });

  router.get("/ar-scout", requirePermission("analytics"), (_req, res) => {
    const rows = db.prepare(
      "SELECT * FROM ar_insights ORDER BY priority ASC, created_at DESC LIMIT 50"
    ).all();
    res.json(rows);
  });

  router.post("/ar-scout/run", requirePermission("analytics"), async (_req: AuthRequest, res) => {
    if (!ANTHROPIC_API_KEY && !GEMINI_API_KEY) {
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
      const text = ANTHROPIC_API_KEY
        ? await askClaude(ANTHROPIC_API_KEY, prompt, 1024)
        : await fetchGemini(GEMINI_API_KEY!, prompt);
      const match = text.match(/\[[\s\S]*\]/);
      if (!match) throw new Error("No JSON array in AI response");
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
      res.json({ ok: true, source: ANTHROPIC_API_KEY ? "claude" : "gemini", count: insights.length });
    } catch (e) {
      res.status(502).json({ error: (e as Error).message });
    }
  });

  router.get("/security", requirePermission("security"), (_req, res) => {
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

  router.get("/cache-stats", requirePermission("security"), (_req, res) => {
    res.json({
      catalog: catalogCache.stats(),
      feed: feedCache.stats(),
    });
  });

  router.get("/health-deep", requirePermission("security"), (req, res) => {
    const checks: { name: string; ok: boolean; detail: string }[] = [];

    try {
      const dbOk = (db.prepare("PRAGMA integrity_check").get() as { integrity_check: string }).integrity_check === "ok";
      checks.push({ name: "db_integrity", ok: dbOk, detail: dbOk ? "ok" : "FAIL" });
    } catch (e) { checks.push({ name: "db_integrity", ok: false, detail: String(e) }); }

    try {
      const fk = (db.prepare("PRAGMA foreign_keys").get() as { foreign_keys: number }).foreign_keys;
      checks.push({ name: "foreign_keys", ok: fk === 1, detail: fk === 1 ? "ON" : "OFF" });
    } catch (e) { checks.push({ name: "foreign_keys", ok: false, detail: String(e) }); }

    const isProd = process.env.NODE_ENV === "production";
    const jwtDefault = !process.env.JWT_SECRET;
    checks.push({
      name: "jwt_secret",
      ok: !isProd || !jwtDefault,
      detail: isProd && jwtDefault ? "INSECURE: using dev default in production!" : "ok",
    });

    try {
      const wal = (db.prepare("PRAGMA journal_mode").get() as { journal_mode: string }).journal_mode;
      checks.push({ name: "wal_mode", ok: wal === "wal", detail: wal });
    } catch (e) { checks.push({ name: "wal_mode", ok: false, detail: String(e) }); }

    try {
      const orphans = (db.prepare("SELECT COUNT(*) as c FROM sessions WHERE created_at < datetime('now', '-30 days')").get() as { c: number }).c;
      checks.push({ name: "stale_sessions", ok: orphans < 1000, detail: `${orphans} stale sessions` });
    } catch (e) { checks.push({ name: "stale_sessions", ok: false, detail: String(e) }); }

    try {
      const logSize = (db.prepare("SELECT COUNT(*) as c FROM audit_log").get() as { c: number }).c;
      checks.push({ name: "audit_log", ok: true, detail: `${logSize} entries` });
    } catch (e) { checks.push({ name: "audit_log", ok: false, detail: String(e) }); }

    try {
      const lastAgent = db.prepare(
        "SELECT created_at FROM audit_log WHERE action LIKE 'agent:%' ORDER BY created_at DESC LIMIT 1"
      ).get() as { created_at: string } | undefined;
      checks.push({ name: "background_agents", ok: !!lastAgent, detail: lastAgent ? `last: ${lastAgent.created_at}` : "no agent activity yet" });
    } catch (e) { checks.push({ name: "background_agents", ok: false, detail: String(e) }); }

    // CSP set by Helmet middleware — verify it propagated to this response
    const cspHeader = res.getHeader("Content-Security-Policy");
    checks.push({ name: "csp_header", ok: !!cspHeader, detail: cspHeader ? "set by helmet" : "missing" });

    const allOk = checks.every(c => c.ok);
    res.status(allOk ? 200 : 207).json({
      status: allOk ? "healthy" : "degraded",
      checks,
      ts: new Date().toISOString(),
    });
  });

  router.post("/seed-synthetic", requirePermission("content"), (req: AuthRequest, res) => {
    if (process.env.NODE_ENV === "production") {
      return res.status(403).json({ error: "Synthetic seeding disabled in production" });
    }

    const n = Math.min(50, Number(req.body.count) || 20);
    const CATEGORIES = ["furniture", "lighting", "bathroom", "kitchen", "bedroom", "decor"];
    const NAMES = ["Nordic Chair", "Oslo Sofa", "Bergen Table", "Fjord Lamp", "Stockholm Shelf",
      "Malmö Bed", "Lund Desk", "Uppsala Mirror", "Kiruna Rug", "Gothenburg Wardrobe"];
    const MODELS = ["/models/russian_entrance_door.glb", "/models/wooden_door.glb", "/models/door_with_frame.glb"];

    // Get or create synthetic seller
    const existingSeller = db.prepare("SELECT id FROM users WHERE email = 'synthetic@ardesign.by'").get() as { id: number } | undefined;
    const sellerId = existingSeller?.id ?? Number(
      db.prepare("INSERT INTO users (email, password_hash, role, consent_given_at, consent_version) VALUES (?, ?, 'seller', datetime('now'), '1.0')")
        .run("synthetic@ardesign.by", "$2b$10$fakehashforsyntheticseller00000000")
        .lastInsertRowid
    );

    const insertProduct = db.prepare(`
      INSERT INTO products (name, category, price, model_url, seller_id, is_active, width_mm, height_mm, depth_mm)
      VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)
    `);
    const insertView = db.prepare(
      "INSERT INTO ar_views (session_id, model_id, created_at) VALUES (?, ?, datetime('now', ? || ' days'))"
    );

    const created: number[] = [];
    db.transaction(() => {
      for (let i = 0; i < n; i++) {
        const name = NAMES[i % NAMES.length] + " " + (i + 1);
        const cat = CATEGORIES[i % CATEGORIES.length];
        const price = Math.round((Math.random() * 900 + 100) * 10) / 10;
        const model = MODELS[i % MODELS.length];
        const w = 400 + Math.floor(Math.random() * 800);
        const h = 400 + Math.floor(Math.random() * 1000);
        const d = 40 + Math.floor(Math.random() * 200);
        const result = insertProduct.run(name, cat, price, model, sellerId, w, h, d);
        const pid = Number(result.lastInsertRowid);
        created.push(pid);

        // Synthetic AR views: realistic distribution (Poisson-like, with recency bias)
        const totalViews = Math.floor(Math.pow(Math.random(), 0.5) * 80);
        for (let v = 0; v < totalViews; v++) {
          const daysAgo = -(Math.random() < 0.6 ? Math.random() * 7 : Math.random() * 28);
          insertView.run(`syn-${pid}-${v}`, pid, String(Math.floor(daysAgo)));
        }
      }
    })();

    res.json({ ok: true, created: created.length, product_ids: created.slice(0, 10) });
  });

  router.get("/pain-analysis", requirePermission("analytics"), async (_req, res) => {
    // Products with high AR views but zero reviews (conversion gap)
    const conversionGap = db.prepare(`
      SELECT p.id, p.name, p.category, p.thumbnail_url,
             COUNT(av.id) as ar_views,
             COUNT(r.id)  as review_count,
             AVG(r.rating) as avg_rating
      FROM products p
      LEFT JOIN ar_views av ON av.model_id = p.id
      LEFT JOIN reviews r ON r.product_id = p.id
      WHERE p.is_active = 1
      GROUP BY p.id
      HAVING ar_views >= 3
      ORDER BY ar_views DESC, review_count ASC
      LIMIT 10
    `).all() as { id: number; name: string; category: string; thumbnail_url: string | null; ar_views: number; review_count: number; avg_rating: number | null }[];

    // Low-rated products (avg < 3.5) with significant review volume
    const lowRated = db.prepare(`
      SELECT p.id, p.name, AVG(r.rating) as avg_rating, COUNT(r.id) as review_count
      FROM products p
      JOIN reviews r ON r.product_id = p.id
      WHERE p.is_active = 1
      GROUP BY p.id
      HAVING avg_rating < 3.5 AND review_count >= 2
      ORDER BY avg_rating ASC
      LIMIT 5
    `).all() as { id: number; name: string; avg_rating: number; review_count: number }[];

    // Most common complaint patterns from recent 1-star reviews
    const oneStarReviews = db.prepare(`
      SELECT r.text, p.name as product_name
      FROM reviews r
      JOIN products p ON p.id = r.product_id
      WHERE r.rating = 1 AND r.text IS NOT NULL AND r.text != ''
      ORDER BY r.created_at DESC
      LIMIT 20
    `).all() as { text: string; product_name: string }[];

    // If AI available — summarize pain patterns
    let painSummary: string | null = null;
    if ((ANTHROPIC_API_KEY || GEMINI_API_KEY) && oneStarReviews.length > 0) {
      const reviewText = oneStarReviews.map(r => `${r.product_name}: "${r.text}"`).join("\n");
      const prompt = `Ты аналитик UX для AR-платформы продажи мебели и дверей. Проанализируй отзывы с оценкой 1 звезда и выяви 3 основные боли клиентов. Отвечай на русском языке, кратко (до 300 символов всего).

Отзывы:
${reviewText}

Ответ: "Боль 1: ... | Боль 2: ... | Боль 3: ..."`;

      try {
        painSummary = ANTHROPIC_API_KEY
          ? (await askClaude(ANTHROPIC_API_KEY, prompt, 256)).trim()
          : await fetchGemini(GEMINI_API_KEY!, prompt);
      } catch { /* silent */ }
    }

    res.json({
      conversion_gap: conversionGap,
      low_rated: lowRated,
      pain_summary: painSummary ?? (oneStarReviews.length === 0 ? "Нет отзывов с оценкой 1 звезда" : "AI не настроен"),
      one_star_count: oneStarReviews.length,
    });
  });

  // POST /api/admin/seller-invite — generate seller invite code
  router.post("/seller-invite", requirePermission("invites"), (req: AuthRequest, res) => {
    const trialDays = Math.min(365, Math.max(1, Number(req.body?.trial_days) || 30));
    const maxUses   = Math.min(100, Math.max(1, Number(req.body?.max_uses)   || 1));
    const note      = String(req.body?.note || "").slice(0, 200);
    const expiresAt = req.body?.expires_at
      ? new Date(req.body.expires_at as string).toISOString()
      : null;

    const code = randomBytes(4).toString("hex").toUpperCase(); // e.g. "A3F7B2C1"
    db.prepare(
      "INSERT INTO seller_invites (code, trial_days, max_uses, note, created_by, expires_at) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(code, trialDays, maxUses, note || null, req.user!.id, expiresAt);

    res.json({ code, trial_days: trialDays, max_uses: maxUses, note: note || null });
  });

  // GET /api/admin/seller-invites — list all invite codes
  router.get("/seller-invites", requirePermission("invites"), (_req, res) => {
    const rows = db.prepare(`
      SELECT si.id, si.code, si.trial_days, si.max_uses, si.used_count,
             si.note, si.expires_at, si.created_at,
             u.email as created_by_email
      FROM seller_invites si
      LEFT JOIN users u ON u.id = si.created_by
      ORDER BY si.created_at DESC
      LIMIT 100
    `).all();
    res.json(rows);
  });

  // POST /api/admin/upload-glb-for/:sellerId — админ загружает GLB ОТ ИМЕНИ
  // продавца. Используется когда фабрика прислала свою модель в чат — админ
  // быстро добавляет в каталог нужного продавца, не давая ему доступ к API.
  router.post("/upload-glb-for/:sellerId", requirePermission("products"), adminGlbUpload.single("file"), async (req: AuthRequest, res) => {
    const sellerId = parseId(req.params.sellerId);
    if (!sellerId) return res.status(400).json({ error: "Invalid seller id" });
    const seller = db.prepare("SELECT id, email, role FROM users WHERE id = ?").get(sellerId) as { id: number; email: string; role: string } | undefined;
    if (!seller) return res.status(404).json({ error: "Продавец не найден" });
    if (seller.role !== "seller" && seller.role !== "admin") {
      return res.status(400).json({ error: "Этот пользователь не продавец" });
    }
    const file = req.file;
    if (!file) return res.status(400).json({ error: "Файл не передан (поле 'file')" });

    const name = String((req.body?.name ?? "")).trim().slice(0, 200);
    const category = String((req.body?.category ?? "")).trim();
    if (!name) return res.status(400).json({ error: "Укажите название товара" });
    if (!VALID_CATEGORIES.has(category)) return res.status(400).json({ error: "Неверная категория" });

    if (file.originalname.toLowerCase().endsWith(".glb") && !adminIsValidGlb(file.buffer)) {
      return res.status(400).json({ error: "Файл не является валидным .glb" });
    }

    // ASCII-only слаг — Scene Viewer падает на кириллице в URL модели.
    const slug = slugifyAscii(name);
    const suffix = randomUUID().split("-")[0];
    const filename = `${slug}-${suffix}.glb`;
    // public/models/uploads/ исключён из rsync --delete (см. deploy/update.sh) —
    // файлы переживают деплой.
    const modelsDir = path.join(process.cwd(), "public", "models", "uploads");
    if (!existsSync(modelsDir)) await mkdir(modelsDir, { recursive: true });
    // Watermark «ARdesign» внутри GLB — защита бренда в AR и скриншотах.
    const finalBuffer = await watermarkGlb(file.buffer);
    await writeFile(path.join(modelsDir, filename), finalBuffer);
    const modelUrl = `/models/uploads/${filename}`;

    const result = db.prepare(`
      INSERT INTO products (name, description, price, category, model_url, thumbnail_url, width_mm, height_mm, depth_mm, seller_id, is_active)
      VALUES (?, '', 0, ?, ?, '', 900, 2050, 40, ?, 1)
    `).run(name, category, modelUrl, sellerId);

    catalogCache.clear();
    res.json({ ok: true, id: result.lastInsertRowid, model_url: modelUrl, seller_email: seller.email });
  });

  return router;
}
