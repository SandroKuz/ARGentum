import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { writeFile, mkdir } from "fs/promises";
import { existsSync } from "fs";
import path from "path";
import { randomBytes } from "crypto";
import type { RouteDeps, AuthRequest } from "./_types.js";
import { validate, schemas } from "../lib/validate.js";
import { LruCache } from "../lib/cache.js";

const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent";
// «Nano Banana» — Gemini image generation. Имя модели у Google менялось +
// бесплатные ключи НЕ имеют доступа к image-генерации (HTTP 404 на все имена).
// Пробуем актуальные модели по очереди. Если все возвращают 404 — это явный
// сигнал «нужен платный ключ», возвращаем понятное сообщение.
const GEMINI_IMAGE_MODELS = [
  "gemini-2.5-flash-image",            // GA — Nano Banana 2.5 (с октября 2025)
  "gemini-2.5-flash-image-preview",    // legacy preview-имя, ещё работает на части ключей
  "gemini-2.0-flash-exp",              // ранний experimental, бесплатные ключи иногда видят
];
const GEMINI_IMAGE_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

// Кэш результатов перекраски: ключ recolor:{productId}:{color} → URL картинки.
// Генерация платная (~$0.04/шт) — кэшируем агрессивно, чтобы не платить дважды.
const recolorCache = new LruCache<string, string>({ max: 300, ttl: 30 * 24 * 60 * 60 * 1000 });

const aiLimiter = rateLimit({
  windowMs: 60 * 1000, max: 10,
  message: { error: "Too many AI requests, try again later" },
  standardHeaders: true, legacyHeaders: false,
});

// Fallback recommendations when Gemini is not configured
const FALLBACK = [
  { style: "Скандинавский",  colors: ["Белый ясень", "Дуб молочный", "Светлый дуб"],  tip: "Лёгкие оттенки дерева сочетаются со светлыми стенами и минималистичной мебелью.", emoji: "🪵" },
  { style: "Современный",    colors: ["Серый антрацит", "Графит", "Матовый чёрный"],   tip: "Тёмные двери создают акцент и отлично смотрятся с белыми стенами.", emoji: "◼" },
  { style: "Классический",   colors: ["Венге", "Тёмный дуб", "Орех итальянский"],      tip: "Тёплые натуральные тона подчёркивают традиционный стиль интерьера.", emoji: "🏛" },
  { style: "Лофт",           colors: ["Серый бетон", "Антрацит", "Ржавый металл"],      tip: "Индустриальные оттенки поддержат сырость фактуры бетона и кирпича.", emoji: "🏗" },
];

interface AiRec { style: string; colors: string[]; tip: string; emoji: string }

async function callGemini(prompt: string, key: string | undefined): Promise<AiRec | null> {
  if (!key) return null;
  try {
    const r = await fetch(`${GEMINI_URL}?key=${key}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.8, maxOutputTokens: 256 },
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) return null;
    const data = await r.json() as { candidates: { content: { parts: { text: string }[] } }[] };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    const m = text.match(/\{[\s\S]*\}/);
    if (!m) return null;
    const rec = JSON.parse(m[0]) as AiRec;
    if (!rec.style || !Array.isArray(rec.colors) || rec.colors.length === 0) return null;
    return rec;
  } catch { return null; }
}

async function callOpenAi(prompt: string): Promise<AiRec | null> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return null;
  try {
    const r = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL ?? "gpt-4o-mini",
        messages: [{ role: "user", content: prompt }],
        temperature: 0.8,
        max_tokens: 256,
        response_format: { type: "json_object" },
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) { console.warn("[AI] OpenAI design HTTP", r.status); return null; }
    const data = await r.json() as { choices?: { message?: { content?: string } }[] };
    const text = data.choices?.[0]?.message?.content ?? "";
    const rec = JSON.parse(text) as AiRec;
    if (!rec.style || !Array.isArray(rec.colors) || rec.colors.length === 0) return null;
    return rec;
  } catch (e) { console.warn("[AI] OpenAI design error:", (e as Error).message); return null; }
}

export function aiRouter({ GEMINI_API_KEY, optionalAuth, db }: RouteDeps) {
  const router = Router();

  // Перекраска платная — ограничиваем жёстче, чем текстовый /design.
  const recolorLimiter = rateLimit({
    windowMs: 60 * 1000, max: 6,
    message: { error: "Слишком часто. Подождите минуту." },
    standardHeaders: true, legacyHeaders: false,
  });

  // POST /api/ai/recolor — «Nano Banana»: вернуть фотореалистичное фото товара
  // в выбранном цвете/материале. Берём оригинальное фото товара из БД, просим
  // Gemini перекрасить ТОЛЬКО предмет, сохранив форму/свет/фон.
  router.post("/recolor", recolorLimiter, optionalAuth, validate(schemas.aiRecolor), async (req: AuthRequest, res) => {
    const { product_id, color, material } = req.body as { product_id: number; color: string; material?: string };

    const product = db.prepare(
      "SELECT id, name, category, thumbnail_url FROM products WHERE id = ? AND is_active = 1"
    ).get(product_id) as { id: number; name: string; category: string; thumbnail_url: string | null } | undefined;
    if (!product) return res.status(404).json({ error: "Товар не найден" });

    const cacheKey = `recolor:${product_id}:${(material || "") + color}`.toLowerCase();
    const cached = recolorCache.get(cacheKey);
    if (cached) return res.json({ image_url: cached, cached: true });

    if (!GEMINI_API_KEY) {
      return res.status(503).json({ error: "Фотореалистичная перекраска скоро будет доступна.", demo: true });
    }

    try {
      // Если у товара есть фото — перекрашиваем его (image-to-image, точнее).
      // Если фото нет (продавец залил только GLB) — генерируем фото из текста
      // (image-from-text), это менее точно, но честно показано бейджем «AI-фото».
      const parts: Array<{ inlineData?: { mimeType: string; data: string }; text?: string }> = [];
      const materialPart = material ? `${material} ` : "";

      if (product.thumbnail_url) {
        const imgUrl = product.thumbnail_url.startsWith("http")
          ? product.thumbnail_url
          : `${process.env.APP_URL || "https://ardesign.by"}${product.thumbnail_url}`;
        try {
          const imgResp = await fetch(imgUrl, { signal: AbortSignal.timeout(8000) });
          if (imgResp.ok) {
            const mimeType = imgResp.headers.get("content-type")?.split(";")[0] || "image/jpeg";
            const imgBuf = Buffer.from(await imgResp.arrayBuffer());
            parts.push({ inlineData: { mimeType, data: imgBuf.toString("base64") } });
            parts.push({ text:
              `Repaint ONLY the ${product.category} object in this photo to ${materialPart}${color} colour/finish. `
              + `Keep the exact same shape, geometry, perspective, lighting, shadows and background unchanged. `
              + `Photorealistic, high detail, realistic material texture. Output only the edited image.` });
          }
        } catch { /* фото недоступно — упадём на text-only */ }
      }
      if (parts.length === 0) {
        parts.push({ text:
          `Photorealistic studio product photo of a single ${product.category} named "${product.name}" `
          + `in ${materialPart}${color} colour/finish. Soft natural lighting, neutral background, `
          + `high detail, realistic material texture, square 1:1 framing, centred subject.` });
      }

      // 2) Gemini image model — пробуем модели по очереди (имена меняются).
      let outB64: string | undefined; let outMime = "image/png"; let lastErr = "";
      for (const model of GEMINI_IMAGE_MODELS) {
        try {
          const r = await fetch(`${GEMINI_IMAGE_BASE}/${model}:generateContent?key=${GEMINI_API_KEY}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts }],
              generationConfig: { responseModalities: ["IMAGE"], temperature: 0.4 },
            }),
            signal: AbortSignal.timeout(30000),
          });
          if (!r.ok) { lastErr = `${model}: HTTP ${r.status} ${(await r.text()).slice(0, 200)}`; continue; }
          const data = await r.json() as {
            candidates?: { content?: { parts?: { inlineData?: { mimeType: string; data: string } }[] } }[];
          };
          const part = data.candidates?.[0]?.content?.parts?.find(p => p.inlineData);
          if (part?.inlineData?.data) { outB64 = part.inlineData.data; outMime = part.inlineData.mimeType || "image/png"; break; }
          lastErr = `${model}: no inlineData in response`;
        } catch (modErr) {
          lastErr = `${model}: ${(modErr as Error).message}`;
        }
      }

      // 2b) Если Gemini не дал картинку — пробуем OpenAI. gpt-image-1 требует
      // высокий tier доступа, dall-e-3 доступен почти всем платным аккаунтам.
      // Пробуем оба по очереди.
      if (!outB64 && process.env.OPENAI_API_KEY) {
        const textPrompt = `Photorealistic studio product photo of a single ${product.category} `
          + `named "${product.name}" in ${materialPart}${color} colour/finish. `
          + `Soft natural lighting, neutral background, high detail, realistic material texture, `
          + `square 1:1 framing, centred subject.`;
        for (const model of ["gpt-image-1", "dall-e-3"]) {
          if (outB64) break;
          try {
            const body: Record<string, unknown> = { model, prompt: textPrompt, n: 1 };
            // dall-e-3 size: 1024x1024 default; gpt-image-1 принимает то же.
            body.size = "1024x1024";
            // dall-e-3 не возвращает b64 по умолчанию — просим явно.
            if (model === "dall-e-3") body.response_format = "b64_json";
            const r = await fetch("https://api.openai.com/v1/images/generations", {
              method: "POST",
              headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
              body: JSON.stringify(body),
              signal: AbortSignal.timeout(30000),
            });
            if (r.ok) {
              const data = await r.json() as { data?: { b64_json?: string; url?: string }[] };
              const b64 = data.data?.[0]?.b64_json;
              if (b64) { outB64 = b64; outMime = "image/png"; break; }
              // Fallback: model вернула URL вместо b64 — скачиваем.
              const url = data.data?.[0]?.url;
              if (url) {
                const imgR = await fetch(url, { signal: AbortSignal.timeout(15000) });
                if (imgR.ok) { outB64 = Buffer.from(await imgR.arrayBuffer()).toString("base64"); outMime = "image/png"; break; }
              }
              lastErr += ` | OpenAI ${model}: no image data`;
            } else {
              lastErr += ` | OpenAI ${model} HTTP ${r.status}`;
            }
          } catch (e) { lastErr += ` | OpenAI ${model}: ${(e as Error).message}`; }
        }
      }

      if (!outB64) throw new Error(lastErr || "all image providers failed");

      // 3) Сохраняем на диск (персистентная папка, переживает деплой).
      const ext = outMime.includes("jpeg") ? "jpg" : outMime.includes("webp") ? "webp" : "png";
      const dir = path.join(process.cwd(), "public", "models", "uploads", "recolor");
      if (!existsSync(dir)) await mkdir(dir, { recursive: true });
      const fname = `${product_id}-${randomBytes(4).toString("hex")}.${ext}`;
      await writeFile(path.join(dir, fname), Buffer.from(outB64, "base64"));
      const url = `/models/uploads/recolor/${fname}`;

      recolorCache.set(cacheKey, url);
      res.json({ image_url: url, cached: false });
    } catch (e) {
      const msg = (e as Error).message;
      console.error("[AI] recolor error:", msg);
      // Бесплатный ключ Gemini не имеет доступа к image-генерации → HTTP 404.
      // Возвращаем понятное сообщение вместо «попробуйте другой цвет».
      if (msg.includes("HTTP 404") || msg.includes("HTTP 403")) {
        return res.status(503).json({
          error: "AI-перекраска требует платного ключа Gemini ИЛИ OPENAI_API_KEY в .env.production.",
          demo: true,
        });
      }
      res.status(502).json({ error: "Не удалось перекрасить. Попробуйте другой цвет.", demo: false });
    }
  });

  // POST /api/ai/design — AI interior style recommendation
  router.post("/design", aiLimiter, optionalAuth, validate(schemas.aiDesign), async (req: AuthRequest, res) => {
    const { product_name, category, current_color } = req.body as { product_name?: string; category?: string; current_color?: string };

    // If no API key — use smart fallback
    if (!GEMINI_API_KEY) {
      const rec = FALLBACK[Math.floor(Math.random() * FALLBACK.length)];
      return res.json(rec);
    }

    const prompt = `Ты эксперт по дизайну интерьеров. Клиент примеряет дверь «${product_name || "дверь"}» (${category === "entrance" ? "входная" : "межкомнатная"}) в AR.${current_color ? ` Текущий цвет двери: ${current_color}.` : ""}

Предложи один стиль интерьера и 3 цвета отделки двери, которые будут хорошо смотреться.

Ответь строго в JSON формате (без markdown, только JSON объект):
{
  "style": "название стиля (1-2 слова)",
  "colors": ["цвет 1", "цвет 2", "цвет 3"],
  "tip": "краткий совет по оформлению (1 предложение, до 100 символов)",
  "emoji": "один эмодзи для стиля"
}`;

    try {
      // 1) Пробуем Gemini.
      const rec = await callGemini(prompt, GEMINI_API_KEY);
      if (rec) return res.json(rec);

      // 2) Если Gemini лёг или ключ бесплатный → OpenAI fallback.
      const oai = await callOpenAi(prompt);
      if (oai) return res.json(oai);

      throw new Error("both Gemini and OpenAI failed");
    } catch (e) {
      // Gemini failed — use fallback silently
      console.error("[AI] Gemini error, using fallback:", (e as Error).message);
      const rec = FALLBACK[Math.floor(Math.random() * FALLBACK.length)];
      res.json(rec);
    }
  });

  return router;
}
