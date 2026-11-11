/**
 * Bulk product import endpoint for sellers.
 *
 * POST /api/import/csv
 *   Body: multipart/form-data { file: CSV, category?: string }
 *   CSV columns: name, price, image_url, [category], [width_mm], [height_mm]
 *   Returns: { queued: number, jobs: { row, name, status }[] }
 *
 * POST /api/import/url
 *   Body: { url: string }  ← single product page URL
 *   Uses Gemini Vision to extract name/price/image from any product page.
 *   Returns: { name, price, image_url, category, suggested: true }
 *
 * GET /api/import/jobs
 *   Returns pending/done import jobs for the seller.
 */
import { hasPermission } from "../lib/staff.js";
import { Router } from "express";
import multer from "multer";
import Papa from "papaparse";
import { rateLimit } from "express-rate-limit";
import { lookup as dnsLookup } from "dns";
import { promisify } from "util";
import type { RouteDeps, AuthRequest } from "./_types.js";
import type { Response, NextFunction } from "express";
import { validate, schemas } from "../lib/validate.js";
import { VALID_CATEGORIES as VALID_CATS } from "../src/lib/categories.js";

const dnsResolve = promisify(dnsLookup);

/**
 * SSRF guard: blocks fetch to private/loopback/link-local addresses.
 * Throws if the URL is disallowed.
 */
async function assertPublicUrl(rawUrl: string): Promise<void> {
  let parsed: URL;
  try { parsed = new URL(rawUrl); } catch { throw new Error("Invalid URL"); }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new Error("Only http/https URLs allowed");
  }

  const host = parsed.hostname;

  // Literal private ranges (no DNS needed)
  const PRIVATE = [
    /^127\./,
    /^10\./,
    /^172\.(1[6-9]|2[0-9]|3[01])\./,
    /^192\.168\./,
    /^169\.254\./,   // link-local / AWS EC2 metadata
    /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./,  // CGNAT
    /^::1$/,
    /^fc[0-9a-f]{2}:/i,
    /^fd[0-9a-f]{2}:/i,
  ];
  const isPrivateLiteral = PRIVATE.some(r => r.test(host));
  if (isPrivateLiteral || host === "localhost" || host === "0.0.0.0") {
    throw new Error("Private/loopback addresses are not allowed");
  }

  // DNS-based check — resolve the hostname and verify the IP is public
  try {
    const { address } = await dnsResolve(host, 4);
    const isPrivateIp = PRIVATE.some(r => r.test(address)) ||
      address === "127.0.0.1" || address === "0.0.0.0";
    if (isPrivateIp) throw new Error("Resolved IP is in private range");
  } catch (e) {
    if ((e as Error).message.includes("private")) throw e;
    // DNS failure is acceptable — let fetch fail naturally
  }
}

const importLimiter = rateLimit({
  windowMs: 60 * 1000, max: 5,
  message: { error: "Import rate limit exceeded. Max 5 imports per minute." },
  standardHeaders: true, legacyHeaders: false,
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 }, // 2 MB CSV max
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === "text/csv" || file.originalname.endsWith(".csv")) cb(null, true);
    else cb(new Error("Only CSV files are accepted"));
  },
});


export function importRouter({ db, authenticate, GEMINI_API_KEY, MESHY_API_KEY }: RouteDeps) {
  const router = Router();

  function requireSeller(req: AuthRequest, res: Response, next: NextFunction) {
    if (req.user?.role !== "seller" && req.user?.role !== "admin") {
      return res.status(403).json({ error: "Sellers only" });
    }
    // Помощник-админ импортирует только с правом «content».
    if (req.user?.role === "admin" && !hasPermission(db, req.user as Parameters<typeof hasPermission>[1], "content")) {
      return res.status(403).json({ error: "Нет права: content" });
    }
    next();
  }

  /**
   * POST /api/import/csv
   * Upload a CSV file with columns: name, price, image_url, category
   * Each row gets a product inserted + Meshy 3D queued if MESHY_API_KEY set.
   */
  router.post("/csv", importLimiter, authenticate, requireSeller, upload.single("file"), async (req: AuthRequest, res: Response) => {
    if (!req.file) return res.status(400).json({ error: "CSV file required (field: file)" });

    const csvText = req.file.buffer.toString("utf-8");
    const { data, errors } = Papa.parse<Record<string, string>>(csvText, {
      header: true, skipEmptyLines: true, transformHeader: h => h.trim().toLowerCase(),
    });

    if (errors.length > 0 && data.length === 0) {
      return res.status(400).json({ error: "CSV parse error", details: errors[0]?.message });
    }

    const defaultCategory = (req.body?.category || "interior") as string;
    const sellerId = req.user!.id;
    const jobs: Array<{ row: number; name: string; status: string; id?: number; error?: string }> = [];

    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      const name = (row.name || row.title || row.product || "").trim();
      const price = Number(row.price || row.цена || 0);
      const imageUrl = (row.image_url || row.image || row.photo || "").trim();
      const cat = VALID_CATS.has(row.category) ? row.category : defaultCategory;

      if (!name) { jobs.push({ row: i + 2, name: "(empty)", status: "skip:name-required" }); continue; }
      if (price <= 0) { jobs.push({ row: i + 2, name, status: "skip:price-invalid" }); continue; }

      // SSRF guard on image URLs from CSV — applied before any fetch/queue
      if (imageUrl) {
        try { await assertPublicUrl(imageUrl); }
        catch { jobs.push({ row: i + 2, name, status: "skip:image-url-blocked" }); continue; }
      }

      // If no image URL or Meshy not configured — create product with placeholder
      const placeholderModel = "/models/placeholder.glb";
      const { lastInsertRowid } = db.prepare(`
        INSERT INTO products (name, price, category, model_url, thumbnail_url, seller_id, is_active)
        VALUES (?, ?, ?, ?, ?, ?, 1)
      `).run(name, price, cat, imageUrl ? `pending:${imageUrl}` : placeholderModel, imageUrl || null, sellerId);

      const productId = Number(lastInsertRowid);

      // Queue Meshy 3D generation in background if image + API key available
      if (imageUrl && MESHY_API_KEY) {
        void queueMeshy3d(db, productId, imageUrl, MESHY_API_KEY).catch(e =>
          console.error(`[import-csv] meshy queue row ${i + 2}:`, (e as Error).message)
        );
        jobs.push({ row: i + 2, name, status: "queued:3d", id: productId });
      } else {
        jobs.push({ row: i + 2, name, status: "created:no-model", id: productId });
      }
    }

    res.json({ queued: jobs.filter(j => j.status.startsWith("queued")).length, total: data.length, jobs });
  });

  /**
   * POST /api/import/url
   * Gemini Vision extracts product data from any URL (smart "autoparsing").
   */
  router.post("/url", importLimiter, authenticate, requireSeller, validate(schemas.importUrl), async (req: AuthRequest, res: Response) => {
    const { url } = req.body as { url: string };

    // SSRF guard runs first — before API key check — so private URLs are
    // always rejected regardless of whether Gemini is configured.
    try {
      await assertPublicUrl(url);
    } catch (e) {
      const msg = (e as Error).message ?? "";
      return res.status(400).json({ error: msg.includes("Invalid URL") ? "Invalid URL" : "URL not allowed" });
    }

    if (!GEMINI_API_KEY) {
      return res.status(503).json({ error: "URL import requires Gemini API key (GEMINI_API_KEY)" });
    }

    try {
      // Стратегия: Playwright ПЕРВЫМ (реальный Chromium + Chrome UA проходит
      // Cloudflare/Bot Fight; steelline.by и каталоги на Tilda/VueStorefront —
      // SPA, отдают пустой shell), fallback на raw fetch если Chromium не
      // установлен / упал. Это надёжнее эвристики «лысой страницы», которая
      // false-negativit'ила для steelline.by (>5kb метатегов с цифрами).
      let html = "";
      let bestImageFromBrowser: string | null = null;
      let stage = "init";

      try {
        stage = "playwright";
        const { fetchRenderedHtml } = await import("../lib/render-html.js");
        const rendered = await fetchRenderedHtml(url);
        if (rendered) {
          html = rendered.html;
          bestImageFromBrowser = rendered.bestImage;
          console.log(`[import/url] playwright ok url=${url} len=${html.length} img=${bestImageFromBrowser ? "yes" : "no"}`);
        } else {
          console.warn("[import/url] playwright returned null (chromium not launched?)");
        }
      } catch (e) {
        console.warn("[import/url] playwright threw:", (e as Error).message);
      }

      if (!html) {
        stage = "fetch";
        try {
          const pageRes = await fetch(url, {
            headers: {
              // Реальный Chrome UA — Cloudflare/CDN не блокируют (наш bot-UA
              // ARDesignBot отвергался Bot Fight Mode сразу).
              "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36",
              "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
              "Accept-Language": "ru-RU,ru;q=0.9,en;q=0.8",
            },
            signal: AbortSignal.timeout(10000),
          });
          console.log(`[import/url] fetch status=${pageRes.status} url=${url}`);
          if (pageRes.ok) html = await pageRes.text();
        } catch (e) {
          console.warn("[import/url] fetch failed:", (e as Error).message);
        }
      }

      if (!html) {
        return res.status(502).json({
          error: `Сайт не отдаёт страницу (stage=${stage}). Возможно блокирует Cloudflare. Попробуйте другую ссылку или введите товар вручную.`,
        });
      }

      // Сначала — БЕСПЛАТНЫЙ парсинг через структурированные данные сайта
      // (JSON-LD Product schema, OpenGraph, microdata, <h1>/<title>). Магазины
      // 2023+ почти все эти данные публикуют для Google. Если получили
      // name+price+image достаточной полноты — возвращаем БЕЗ AI-вызовов.
      // Экономит лимиты Gemini, обходит geo-блок OpenAI (403 для РБ), быстрее.
      const structured = parseStructuredData(html, url);
      // Картинку берём из структуры ИЛИ из playwright (best_image на странице).
      const resolvedImage = structured.image_url || bestImageFromBrowser || "";
      // «Достаточно данных»: есть имя И (цена ИЛИ картинка). steelline отдаёт
      // имя в <h1>, цену в микроданных, картинку через JS (playwright).
      if (structured.name && (structured.price > 0 || resolvedImage)) {
        console.log(`[import/url] extracted via structured-data: name="${structured.name.slice(0, 60)}" price=${structured.price} img=${!!resolvedImage}`);
        return res.json({
          suggested: true,
          source_url: url,
          source: "structured-data",
          ...structured,
          image_url: resolvedImage,
        });
      }

      // Extract text content (strip tags, limit to 4000 chars for Gemini)
      const text = html
        .replace(/<script[\s\S]*?<\/script>/gi, "")
        .replace(/<style[\s\S]*?<\/style>/gi, "")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .slice(0, 4000);

      const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent";
      const prompt = `Analyze this product page text and extract product information. Return ONLY valid JSON.

Page text:
${text}

Return JSON with these exact fields:
{
  "name": "product name in Russian or original language",
  "price": number (price in BYN or original currency, 0 if not found),
  "category": one of "entrance" | "interior" | "furniture" | "lighting",
  "image_url": "best product image URL if mentioned in text, or empty string",
  "description": "1-2 sentence description",
  "width_mm": number or null,
  "height_mm": number or null
}`;

      // Сначала пробуем Gemini, при отказе — OpenAI (если есть ключ).
      // Логи статусов нужны: раньше при провале обоих видели только
      // «AI provider did not return JSON» без деталей.
      let rawText = "";
      let aiTrace = "";
      try {
        const geminiRes = await fetch(`${GEMINI_URL}?key=${GEMINI_API_KEY}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
          signal: AbortSignal.timeout(15000),
        });
        aiTrace += `gemini=${geminiRes.status}`;
        if (geminiRes.ok) {
          const data = await geminiRes.json() as { candidates?: Array<{ content: { parts: Array<{ text: string }> } }> };
          rawText = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
          aiTrace += `,len=${rawText.length}`;
        } else {
          aiTrace += `,body=${(await geminiRes.text()).slice(0, 160).replace(/\s+/g, " ")}`;
        }
      } catch (e) { aiTrace += `gemini-err=${(e as Error).message}`; }

      if (!rawText && process.env.OPENAI_API_KEY) {
        try {
          const r = await fetch("https://api.openai.com/v1/chat/completions", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
            body: JSON.stringify({
              model: process.env.OPENAI_MODEL ?? "gpt-4o-mini",
              messages: [{ role: "user", content: prompt }],
              temperature: 0.2,
              response_format: { type: "json_object" },
            }),
            signal: AbortSignal.timeout(20000),
          });
          aiTrace += ` | openai=${r.status}`;
          if (r.ok) {
            const d = await r.json() as { choices?: { message?: { content?: string } }[] };
            rawText = d.choices?.[0]?.message?.content ?? "";
            aiTrace += `,len=${rawText.length}`;
          } else {
            aiTrace += `,body=${(await r.text()).slice(0, 160).replace(/\s+/g, " ")}`;
          }
        } catch (e) { aiTrace += ` | openai-err=${(e as Error).message}`; }
      }

      console.log(`[import/url] ai trace: ${aiTrace} (html_len=${html.length})`);

      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error(
          `AI не извлёк данные (${aiTrace}). Сайт защищён от парсинга или ключ AI без доступа — введите товар вручную.`,
        );
      }

      const extracted = JSON.parse(jsonMatch[0]) as {
        name: string; price: number; category: string;
        image_url: string; description: string; width_mm: number | null; height_mm: number | null;
      };

      res.json({
        suggested: true,
        source_url: url,
        name: extracted.name || "",
        price: extracted.price || 0,
        category: VALID_CATS.has(extracted.category) ? extracted.category : "interior",
        // Если AI не нашёл картинку — берём og:image / самую крупную с rendered HTML.
        image_url: extracted.image_url || bestImageFromBrowser || "",
        description: extracted.description || "",
        width_mm: extracted.width_mm || null,
        height_mm: extracted.height_mm || null,
      });
    } catch (e) {
      const msg = (e as Error).message ?? "";
      console.error("[import/url] extract failed:", msg);
      // Возвращаем ПОНЯТНЫЙ текст в UI (раньше было «Failed to extract product data»).
      res.status(502).json({
        error: msg.includes("ключа") || msg.includes("вручную")
          ? msg
          : "Не удалось извлечь данные. Скорее всего сайт защищён от парсинга или у нас нет AI-ключа. Введите товар вручную через «Добавить товар».",
      });
    }
  });

  // POST /api/import/catalog  — массовый импорт раздела магазина.
  // { url: "https://steelline.by/vhodnye-dveri/..." } → возвращает массив
  // suggested-карточек по всем найденным товарам (без записи в БД — продавец
  // увидит превью и подтвердит). Дифференциатор: ARIGAMI/Easyteka просят
  // загружать вручную или CSV, у нас «дал ссылку → все товары».
  //
  // Ограничения: max 40 товаров за раз (защита от DOS на сервер магазина и
  // от лимитов наших AI-fallback'ов). Конкурентность — 4 запроса параллельно.
  router.post("/catalog", importLimiter, authenticate, requireSeller,
    validate(schemas.importUrl), async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { url } = req.body as { url: string };
      try { await assertPublicUrl(url); }
      catch (e) { res.status(400).json({ error: (e as Error).message }); return; }

      // Получаем страницу раздела через Playwright (или fetch).
      let html = "";
      let stage = "playwright";
      try {
        const { fetchRenderedHtml } = await import("../lib/render-html.js");
        const r = await fetchRenderedHtml(url);
        if (r) html = r.html;
      } catch (e) { console.warn("[import/catalog] playwright:", (e as Error).message); }
      if (!html) {
        stage = "fetch";
        try {
          const r = await fetch(url, {
            headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/121.0.0.0 Safari/537.36" },
            signal: AbortSignal.timeout(15000),
          });
          if (r.ok) html = await r.text();
        } catch { /* fallthrough */ }
      }
      if (!html) {
        res.status(502).json({ error: `Раздел не открылся (stage=${stage}). Проверьте ссылку.` });
        return;
      }

      const links = findProductLinks(html, url, 40);
      if (links.length === 0) {
        res.status(422).json({
          error: "На странице не найдено ссылок на товары. Дайте ссылку на каталог-раздел, не на главную.",
          hint: "Например для steelline: /vhodnye-dveri/teplye-dveri (раздел), не /vhodnye-dveri/dver-atlantic-h-b-1- (один товар) и не /vhodnye-dveri (это страница фильтров)",
        });
        return;
      }
      // Cap 25 товаров за раз — иначе не уложимся в таймаут (даже на raw fetch).
      // Больше — пусть продавец сделает 2 захода (разные подразделы).
      const capped = links.slice(0, 25);
      console.log(`[import/catalog] ${url} → ${capped.length}/${links.length} товаров, raw-fetch (concurrency=8)...`);

      // Извлекаем каждый товар: СНАЧАЛА raw fetch (≈300мс, лёгкий) — у
      // большинства магазинов структурные данные есть в сыром HTML
      // (steelline: имя в <h1>/description, цена в микроданных). Playwright
      // (≈3с) — только fallback если raw пустой. Это в 10× быстрее, успеваем
      // в таймаут даже на 25 товарах. Concurrency 8 (raw fetch лёгкий).
      const CONCURRENCY = 8;
      const products: Array<Record<string, unknown> & { source_url: string; error?: string }> = [];
      let i = 0;
      async function extractOne(link: string): Promise<void> {
        let pageHtml = "";
        let bestImg: string | null = null;
        // 1) raw fetch с Chrome UA
        try {
          const r = await fetch(link, {
            headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/121.0.0.0 Safari/537.36" },
            signal: AbortSignal.timeout(8000),
          });
          if (r.ok) pageHtml = await r.text();
        } catch { /* fallthrough */ }
        // 2) Playwright только если raw пустой/без товара
        const looksThin = !pageHtml || pageHtml.length < 3000 || !/руб|byn|цена|price|h1/i.test(pageHtml);
        if (looksThin) {
          try {
            const { fetchRenderedHtml } = await import("../lib/render-html.js");
            const rendered = await fetchRenderedHtml(link);
            if (rendered?.html) { pageHtml = rendered.html; bestImg = rendered.bestImage; }
          } catch { /* keep raw */ }
        }
        if (!pageHtml) { products.push({ source_url: link, error: "page-empty" }); return; }
        const ex = parseStructuredData(pageHtml, link);
        const img = ex.image_url || bestImg || "";
        if (!ex.name || (!ex.price && !img)) { products.push({ source_url: link, error: "no-data", ...ex }); return; }
        products.push({ source_url: link, ...ex, image_url: img });
      }
      async function worker(): Promise<void> {
        while (i < capped.length) {
          const link = capped[i++];
          try { await extractOne(link); }
          catch (e) { products.push({ source_url: link, error: (e as Error).message }); }
        }
      }
      await Promise.all(Array.from({ length: CONCURRENCY }, worker));

      const good = products.filter(p => !p.error && p.name);
      console.log(`[import/catalog] готово: ${good.length}/${products.length} товаров извлечено`);
      res.json({
        source_url: url,
        total_links: links.length,
        extracted: good.length,
        failed: products.length - good.length,
        products,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

// ── Structured-data extractor (без AI) ─────────────────────────────────────
// Извлекает товар из HTML страницы по: JSON-LD (schema.org Product),
// OpenGraph мета-тегам, microdata, и сильным эвристикам по тексту.
// Закрывает 80% случаев — большинство e-com сайтов публикуют это для Google.
// БЕСПЛАТНО, мгновенно, без лимитов LLM, обходит geo-блок OpenAI для РБ.

export interface ExtractedProduct {
  name: string;
  price: number;
  category: string;
  image_url: string;
  description: string;
  width_mm: number | null;
  height_mm: number | null;
}

export function parseStructuredData(html: string, sourceUrl: string): ExtractedProduct {
  const out: ExtractedProduct = {
    name: "", price: 0, category: "interior",
    image_url: "", description: "", width_mm: null, height_mm: null,
  };

  // 1) JSON-LD: <script type="application/ld+json">{"@type":"Product",...}</script>
  // Магазины 2023+ ставят это для Google Merchant и Rich Results.
  const ldMatches = html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const m of ldMatches) {
    try {
      const ld = JSON.parse(m[1].trim()) as unknown;
      const nodes = Array.isArray(ld) ? ld : [ld];
      // Иногда внутри @graph массив объектов
      const flat: Record<string, unknown>[] = [];
      for (const n of nodes) {
        if (!n || typeof n !== "object") continue;
        const node = n as Record<string, unknown>;
        flat.push(node);
        const graph = node["@graph"];
        if (Array.isArray(graph)) flat.push(...graph as Record<string, unknown>[]);
      }
      for (const node of flat) {
        const type = node["@type"];
        const isProduct = type === "Product" || (Array.isArray(type) && type.includes("Product"));
        if (!isProduct) continue;
        if (!out.name && typeof node.name === "string") out.name = node.name;
        if (!out.description && typeof node.description === "string") out.description = node.description.slice(0, 300);
        // image: string | string[] | { url: string }
        if (!out.image_url) {
          const img = node.image;
          if (typeof img === "string") out.image_url = img;
          else if (Array.isArray(img) && img.length > 0) out.image_url = typeof img[0] === "string" ? img[0] : ((img[0] as Record<string, unknown>)?.url as string) ?? "";
          else if (img && typeof img === "object") out.image_url = (img as Record<string, unknown>).url as string ?? "";
        }
        // offers: { price: ... } | [...]
        const offers = node.offers;
        const firstOffer = Array.isArray(offers) ? offers[0] as Record<string, unknown> : offers as Record<string, unknown>;
        if (firstOffer && !out.price) {
          const p = firstOffer.price ?? firstOffer.lowPrice;
          const n = typeof p === "string" ? parseFloat(p.replace(/[\s,]/g, "")) : (p as number);
          if (Number.isFinite(n) && n > 0) out.price = n;
        }
      }
      if (out.name && out.price && out.image_url) break;
    } catch { /* битый JSON-LD — продолжаем */ }
  }

  // 2) OpenGraph fallback (og:title, og:image, og:description, product:price:amount)
  if (!out.name) {
    const og = html.match(/<meta\s+property=["']og:title["']\s+content=["']([^"']+)["']/i);
    if (og) out.name = decodeHtml(og[1]);
  }
  if (!out.image_url) {
    const og = html.match(/<meta\s+property=["']og:image(:secure_url)?["']\s+content=["']([^"']+)["']/i);
    if (og) out.image_url = og[2];
  }
  if (!out.description) {
    const og = html.match(/<meta\s+property=["']og:description["']\s+content=["']([^"']+)["']/i)
      ?? html.match(/<meta\s+name=["']description["']\s+content=["']([^"']+)["']/i);
    if (og) out.description = decodeHtml(og[1]).slice(0, 300);
  }
  if (!out.price) {
    const og = html.match(/<meta\s+property=["']product:price:amount["']\s+content=["']([0-9.,]+)["']/i)
      ?? html.match(/<meta\s+itemprop=["']price["']\s+content=["']([0-9.,]+)["']/i);
    if (og) {
      const n = parseFloat(og[1].replace(/[\s,]/g, "."));
      if (Number.isFinite(n) && n > 0) out.price = n;
    }
  }

  // 3) Микроданные: <span itemprop="price" content="...">
  if (!out.price) {
    const md = html.match(/<[^>]+itemprop=["']price["'][^>]*(?:content=["']([0-9.,]+)|>([^<]+)<)/i);
    if (md) {
      const raw = (md[1] || md[2] || "").replace(/[^\d.,]/g, "").replace(",", ".");
      const n = parseFloat(raw);
      if (Number.isFinite(n) && n > 0) out.price = n;
    }
  }

  // 3b) Имя — каскад источников. У steelline JSON-LD/OG пусты, имя «спрятано»:
  // в <h1> сидит «Главная» (меню), а название модели — в начале описания
  // («Модель «Атлантик» — теплая дверь...»). Парсим в порядке надёжности:
  //   description («Модель «X» / «X» — описание»)
  //   itemprop=name → h1 (с фильтром мусора) → og:title → URL-slug → title
  // Plus blacklist общих слов (главная/каталог/контакты), которые часто
  // попадают первым h1 (меню/breadcrumb), но точно не имя товара.
  if (!out.name) {
    const NAME_JUNK = /^(главная|home|каталог|catalog|контакты|contacts?|корзина|cart|меню|menu|поиск|search|вход|login|войти|sign\s*in|регистрация|register)$/i;
    const candidates: string[] = [];

    // 1) Из description: «Модель «Атлантик» — ...» / «"X" – ...» / «X – описание»
    if (out.description) {
      const quoted = out.description.match(/[«"„""']([^«»"„""']{2,80})[»"""']/);
      if (quoted) candidates.push(quoted[1]);
    }
    // 2) itemprop=name (Schema.org microdata)
    const ip = html.match(/<[^>]+itemprop=["']name["'][^>]*>([\s\S]{1,200}?)<\//i);
    if (ip) candidates.push(ip[1]);
    // 3) h1 (все, отфильтруем мусор после)
    for (const m of html.matchAll(/<h1[^>]*>([\s\S]{1,300}?)<\/h1>/gi)) {
      candidates.push(m[1]);
      if (candidates.length > 6) break;
    }
    // 4) og:title
    const og = html.match(/<meta\s+property=["']og:title["']\s+content=["']([^"']+)["']/i);
    if (og) candidates.push(og[1]);
    // 5) URL-slug: /vhodnye-dveri/dver-atlantic-h-b-1- → «Atlantic H B 1»
    try {
      const lastSeg = new URL(sourceUrl).pathname.split("/").filter(Boolean).pop() ?? "";
      const fromSlug = lastSeg
        .replace(/^dver[-_]/i, "")          // отрезаем «двери-» из начала
        .replace(/[-_]/g, " ").trim();
      if (fromSlug) candidates.push(fromSlug);
    } catch { /* invalid url */ }
    // 6) <title> — последняя надежда
    const t = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    if (t) candidates.push(t[1]);

    for (const c of candidates) {
      const cleaned = decodeHtml(c.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim())
        .split(/\s+[—|–·]\s+|\s+\|\s+/)[0].trim();
      if (cleaned.length >= 2 && cleaned.length <= 200 && !NAME_JUNK.test(cleaned)) {
        out.name = cleaned;
        break;
      }
    }
  }

  // 4) Эвристика категории по тексту (грубая, но достаточная для дефолта)
  const lower = html.toLowerCase();
  if (/входн|металлическ.*двер|сейф-двер/i.test(html)) out.category = "entrance";
  else if (/межкомнатн|двер.*комн/i.test(html)) out.category = "interior";
  else if (/диван|кресл|стол|шкаф|кроват|мебел|комод/i.test(html)) out.category = "furniture";
  else if (/люстр|светильник|лампа|подсветк|освещен/i.test(html)) out.category = "lighting";
  else if (/забор|ограждени|калитк|секц/i.test(html)) out.category = "fence";
  else if (/лестниц|ступен|перил/i.test(html)) out.category = "stairs";
  else if (/декор|ваза|картин|зеркал/i.test(html)) out.category = "decor";
  void lower;

  // Превращаем относительный image_url в абсолютный
  if (out.image_url && !/^https?:/i.test(out.image_url)) {
    try {
      out.image_url = new URL(out.image_url, sourceUrl).href;
    } catch { /* invalid base — оставляем как есть */ }
  }

  out.name = out.name.trim().slice(0, 200);
  return out;
}

function decodeHtml(s: string): string {
  return s
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&nbsp;/g, " ");
}

// ── Каталог: поиск ссылок на товары ────────────────────────────────────────
// Собирает уникальные URL карточек товаров со страницы каталога. Эвристика:
// ссылки, которые повторяют префикс пути каталога и содержат «глубже» сегмент.
// Покрывает большинство e-com (включая Tilda Store, где карточки — /tovar/...
// или /<catalog>/<slug>). Сознательно НЕ умный: точную фильтрацию мусора
// делает уже извлечение (страница без name+image отбрасывается).
export function findProductLinks(html: string, catalogUrl: string, max = 60): string[] {
  let base: URL;
  try { base = new URL(catalogUrl); } catch { return []; }
  const out = new Set<string>();
  const hrefs = html.matchAll(/<a\b[^>]*href=["']([^"'#?]+)[^"']*["']/gi);
  const catSeg = base.pathname.split("/").filter(Boolean)[0] ?? "";

  // Паттерны фильтров/категорий, которые часто маскируются под товары
  // (steelline: /vhodnye-dveri/belye, /so-steklom, /special-price, /s-X, /with-X).
  // Это НЕ товары — отбрасываем чтобы catalog-import не лил их пачкой.
  const FILTER_PATTERNS = [
    /^(belye|chernye|seryje|korichnevye|zheltye|krasnye|sinie|zelenye)$/i,  // цвета
    /^(s-|so-|sо-|so |so_|with-|s_|so |bez-|bez_)/i,                          // «с-чем-то», «без-чего-то»
    /^(special|action|akcii|sale|hit|new|novinka|popular|top|best)/i,         // маркетинг
    /^(category|kategoriya|filter|filtr|tag|tags)/i,                           // фильтр-страницы
    /^(bystroe|garant|kredit|dostavka|oplata|service)/i,                       // не-товары
    /^(price|color|size|razmer|cena|stoimost)/i,                               // sort/filter атрибуты
  ];

  for (const m of hrefs) {
    let abs: URL;
    try { abs = new URL(m[1], base); } catch { continue; }
    if (abs.host !== base.host) continue;
    const segs = abs.pathname.split("/").filter(Boolean);
    if (segs.length < 2) continue;
    const lastSeg = segs[segs.length - 1].toLowerCase();

    // Карточка товара: путь глубже каталога ИЛИ явный товарный сегмент.
    const looksProduct =
      (catSeg && segs[0] === catSeg && segs.length >= 2) ||
      /\/(tovar|product|catalog|item|p)\//i.test(abs.pathname);
    const isJunk = /\.(jpg|png|webp|pdf|svg|css|js)$/i.test(abs.pathname) ||
      /(contacts?|about|delivery|dostavka|oplata|blog|news|cart|korzina|login|policy|privacy|tags?|sertif)/i.test(abs.pathname) ||
      FILTER_PATTERNS.some(r => r.test(lastSeg));
    if (looksProduct && !isJunk) {
      abs.search = ""; abs.hash = "";
      out.add(abs.href.replace(/\/$/, ""));
      if (out.size >= max) break;
    }
  }
  out.delete(catalogUrl.replace(/\/$/, ""));
  return [...out];
}

// ── Meshy queue helper ─────────────────────────────────────────────────────
const MESHY_API = "https://api.meshy.ai/openapi/v2";

async function queueMeshy3d(
  db: import("better-sqlite3").Database,
  productId: number,
  imageUrl: string,
  apiKey: string,
): Promise<void> {
  // Submit to Meshy
  const r = await fetch(`${MESHY_API}/image-to-3d`, {
    method: "POST",
    headers: { "Authorization": `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ image_url: imageUrl, enable_pbr: true }),
  });
  if (!r.ok) throw new Error(`Meshy submit: ${r.status}`);
  const { result: taskId } = await r.json() as { result: string };

  // Poll until done (max 5 minutes)
  for (let attempt = 0; attempt < 150; attempt++) {
    await new Promise(r => setTimeout(r, 2000));
    const poll = await fetch(`${MESHY_API}/image-to-3d/${taskId}`, {
      headers: { "Authorization": `Bearer ${apiKey}` },
    });
    if (!poll.ok) continue;
    const task = await poll.json() as { status: string; model_urls?: { glb?: string } };
    if (task.status === "succeeded" && task.model_urls?.glb) {
      db.prepare("UPDATE products SET model_url = ? WHERE id = ?").run(task.model_urls.glb, productId);
      console.log(`[import-csv] Meshy 3D ready → product ${productId}: ${task.model_urls.glb}`);
      return;
    }
    if (task.status === "failed" || task.status === "expired") {
      db.prepare("UPDATE products SET model_url = '/models/placeholder.glb' WHERE id = ?").run(productId);
      throw new Error(`Meshy task ${taskId} ${task.status}`);
    }
  }
  throw new Error(`Meshy timeout for product ${productId}`);
}
