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

  return router;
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
