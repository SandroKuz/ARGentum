/**
 * Centralised Zod v4 schemas + validation middleware.
 *
 * Usage:
 *   import { validate, schemas } from "../lib/validate.js";
 *   router.post("/login", validate(schemas.login), handler);
 */
import { z } from "zod";
import type { Request, Response, NextFunction } from "express";
import { CATEGORY_SLUGS } from "../src/lib/categories.js";

// ─── Re-usable primitives (Zod v4 API) ───────────────────────────────────

const email    = z.string().trim().email({ error: "Введите корректный email" }).max(254, { error: "Слишком длинный email" }).toLowerCase();
// Минимум 8 — синхронно с формой AuthPage (minLength) и подсказкой i18n.
const password = z.string().min(8, { error: "Пароль — минимум 8 символов" }).max(128, { error: "Пароль слишком длинный" });
const nonEmpty = (max = 500) => z.string().trim().min(1).max(max);
const price    = z.coerce.number().positive().max(9_999_999);
const percent  = z.coerce.number().min(0).max(100).int().default(0);
const category = z.enum(CATEGORY_SLUGS);
const url      = z.string().url().max(2048);
const optUrl   = z.union([url, z.literal(""), z.null(), z.undefined()]).optional();

// ─── Schemas ──────────────────────────────────────────────────────────────

export const schemas = {
  register: z.object({
    email,
    password,
    consent: z.literal(true, { error: "Необходимо принять условия обработки персональных данных (99-З)" }),
    invite_code: z.string().min(1).max(32).optional(),
    ref: z.string().regex(/^[0-9a-z]{1,8}$/i, "Invalid ref code").optional(),
  }),

  login: z.object({
    email,
    password: z.string().min(1).max(128),
  }),

  // Email magic-code — step 1 (request a code).
  magicStart: z.object({
    email,
    consent: z.literal(true, { error: "Необходимо принять условия обработки персональных данных (99-З)" }).optional(),
    ref: z.string().regex(/^[0-9a-z]{1,8}$/i).optional(),
  }),

  // Email magic-code — step 2 (verify).
  magicVerify: z.object({
    email,
    code: z.string().trim().regex(/^\d{6}$/, "6 цифр"),
  }),

  // Telegram Login Widget payload.
  telegramLogin: z.object({
    id: z.number().int().positive(),
    first_name: z.string().max(64).optional(),
    last_name:  z.string().max(64).optional(),
    username:   z.string().max(64).optional(),
    photo_url:  z.string().url().max(2048).optional(),
    auth_date:  z.number().int().positive(),
    hash:       z.string().regex(/^[0-9a-f]{64}$/i),
    ref:        z.string().regex(/^[0-9a-z]{1,8}$/i).optional(),
  }),

  // SMS-OTP — step 1 (request).
  smsStart: z.object({
    phone: z.string().trim().min(7).max(20),
    consent: z.literal(true, { error: "Необходимо принять условия обработки персональных данных (99-З)" }).optional(),
    ref: z.string().regex(/^[0-9a-z]{1,8}$/i).optional(),
  }),

  // SMS-OTP — step 2 (verify).
  smsVerify: z.object({
    phone: z.string().trim().min(7).max(20),
    code:  z.string().trim().regex(/^\d{6}$/, "6 цифр"),
  }),

  createProduct: z.object({
    name:          nonEmpty(200),
    price,
    category,
    model_url:     z.string().min(1).max(2048),
    thumbnail_url: optUrl,
    width_mm:      z.coerce.number().int().min(1).max(99999).optional(),
    height_mm:     z.coerce.number().int().min(1).max(99999).optional(),
    depth_mm:      z.coerce.number().int().min(1).max(9999).optional(),
  }),

  updateProduct: z.object({
    name:      nonEmpty(200).optional(),
    price:     price.optional(),
    is_active: z.boolean().optional(),
  }),

  createReferral: z.object({
    product_id:       z.coerce.number().int().positive(),
    discount_percent: percent,
  }),

  createPayment: z.object({
    email: email.optional(),
  }),

  importUrl: z.object({
    // Only allow public http/https — SSRF guard at schema layer (defence in depth)
    url: z.string().url().max(2048)
      .refine(u => /^https?:\/\//i.test(u), "Only http/https URLs allowed"),
  }),

  aiDesign: z.object({
    product_name:  nonEmpty(200).optional(),
    category:      category.optional(),
    current_color: z.string().max(50).optional(),
  }),

  // Nano Banana — фотореалистичная перекраска товара (Gemini image gen)
  aiRecolor: z.object({
    product_id: z.coerce.number().int().positive(),
    color:      nonEmpty(60),               // ярлык цвета/материала, напр. «Орех», «Бархат изумруд»
    material:   z.string().max(60).optional(),
  }),

  presign: z.object({
    filename:     nonEmpty(255).refine(
      (n: string) => /\.(glb|gltf|jpg|jpeg|png|webp)$/i.test(n),
      "Allowed: GLB, GLTF, JPG, PNG, WEBP",
    ),
    content_type: z.string().max(100).optional(),
  }),

  review: z.object({
    rating:  z.coerce.number().int().min(1).max(5),
    text:    z.string().trim().max(2000).optional(),
    ar_used: z.coerce.boolean().optional(),
  }),

  vote: z.object({
    product_a: z.coerce.number().int().positive(),
    product_b: z.coerce.number().int().positive(),
    choice:    z.enum(["a", "b"]),
  }),
};

export type SchemaName = keyof typeof schemas;

// ─── Validation middleware ────────────────────────────────────────────────

export function validate<T extends z.ZodTypeAny>(schema: T) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const details = result.error.issues.map((e: z.ZodIssue) => ({
        path: e.path.join("."),
        message: e.message,
      }));
      // body.error is the FIRST issue's human-readable message (localised),
      // not a generic "Validation failed" — both the UI toast and the
      // E2E tests assert on the actual content (e.g. "99-З" in the consent
      // error). Full details still available under body.details for debug.
      const primary = details[0]?.message ?? "Validation failed";
      res.status(422).json({ error: primary, details });
      return;
    }
    req.body = result.data;
    next();
  };
}
