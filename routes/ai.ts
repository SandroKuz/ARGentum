import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import type { RouteDeps, AuthRequest } from "./_types.js";
import { validate, schemas } from "../lib/validate.js";

const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent";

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

export function aiRouter({ GEMINI_API_KEY, optionalAuth }: RouteDeps) {
  const router = Router();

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
      const r = await fetch(`${GEMINI_URL}?key=${GEMINI_API_KEY}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.8, maxOutputTokens: 256 },
        }),
        signal: AbortSignal.timeout(8000),
      });

      if (!r.ok) throw new Error(`Gemini error: ${r.status}`);
      const data = await r.json() as {
        candidates: { content: { parts: { text: string }[] } }[]
      };
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";

      // Extract JSON from response (strip potential markdown fences)
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new Error("No JSON in Gemini response");
      const rec = JSON.parse(jsonMatch[0]) as {
        style: string; colors: string[]; tip: string; emoji: string;
      };

      // Validate shape
      if (!rec.style || !Array.isArray(rec.colors) || rec.colors.length === 0) {
        throw new Error("Invalid Gemini response shape");
      }

      res.json(rec);
    } catch (e) {
      // Gemini failed — use fallback silently
      console.error("[AI] Gemini error, using fallback:", (e as Error).message);
      const rec = FALLBACK[Math.floor(Math.random() * FALLBACK.length)];
      res.json(rec);
    }
  });

  return router;
}
