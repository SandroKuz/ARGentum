/**
 * Lead captures — pre-launch waitlist, AR-оценщик landing, B2B заявки от магазинов.
 *
 * POST /api/leads — anonymous, rate-limited.
 *   - source: "ar-evaluator" | "waitlist" | "newsletter" — light schema (email only)
 *   - source: "b2b-seller" — расширенная: email + phone + company_name + unp (9 цифр)
 *     УНП уникален в таблице → один магазин = одна заявка (anti-spam).
 *
 * Returns 200 on success/duplicate (idempotent). 422 on validation. 429 on rate-limit.
 * Telegram уведомление шлётся ВСЕГДА — даже на повторную заявку (с пометкой «повтор»),
 * чтобы founder видел, что магазин настойчиво стучится.
 */
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import type { RouteDeps } from "./_types.js";
import { audit, clientIp } from "../lib/audit.js";
import { notifyNewLead } from "../lib/telegram.js";

const leadLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  message: { error: "Слишком много запросов. Попробуйте через час." },
});

// Базовая схема — email-only lead-magnets (AR-evaluator, waitlist).
const SimpleLeadSchema = z.object({
  email:   z.string().trim().email().max(254).toLowerCase(),
  source:  z.enum(["ar-evaluator", "waitlist", "newsletter"]),
  consent: z.literal(true, { error: "Необходимо согласие на обработку e-mail (99-З)" }),
});

// B2B-форма — заявка магазина. Strict validation, чтобы недобросовестные шопы
// не флудили мусором. УНП = ровно 9 цифр (формат МНС РБ).
const B2BLeadSchema = z.object({
  email:        z.string().trim().email().max(254).toLowerCase(),
  source:       z.literal("b2b-seller"),
  consent:      z.literal(true, { error: "Необходимо согласие на обработку данных (99-З)" }),
  phone:        z.string().trim().min(7).max(20).regex(/^[+\d\s()-]+$/, "Только цифры, пробелы и + - ( )"),
  company_name: z.string().trim().min(2).max(200),
  unp:          z.string().trim().regex(/^\d{9}$/, "УНП — ровно 9 цифр (формат МНС РБ)"),
});

const LeadSchema = z.discriminatedUnion("source", [SimpleLeadSchema, B2BLeadSchema]);

export function leadsRouter({ db }: RouteDeps) {
  const router = Router();

  router.post("/", leadLimiter, async (req, res) => {
    const parsed = LeadSchema.safeParse(req.body);
    if (!parsed.success) {
      const detail = parsed.error.issues[0]?.message ?? "Validation failed";
      return res.status(422).json({ error: detail });
    }
    const data = parsed.data;
    const ip = clientIp(req as Parameters<typeof clientIp>[0]);
    const isB2B = data.source === "b2b-seller";

    // Идемпотентность:
    //  - простой lead — UNIQUE(email, source)
    //  - B2B — UNIQUE на unp (любой повторный INSERT по тому же УНП → 0 changes)
    // INSERT OR IGNORE возвращает result.changes = 0 на дубль.
    const result = isB2B
      ? db.prepare(`
          INSERT OR IGNORE INTO leads (email, source, consent, phone, company_name, unp)
          VALUES (?, ?, 1, ?, ?, ?)
        `).run(data.email, data.source, data.phone, data.company_name, data.unp)
      : db.prepare(`
          INSERT OR IGNORE INTO leads (email, source, consent)
          VALUES (?, ?, 1)
        `).run(data.email, data.source);

    const isDuplicate = result.changes === 0;
    audit(db, {
      action: isDuplicate ? "lead_duplicate" : "lead_capture",
      target: data.source,
      ip,
    });

    // Авто-генерация персонального инвайт-кода под каждую B2B-заявку.
    // Только для НОВЫХ (не duplicate) и только B2B. Код — 12 hex символов
    // (64 бита энтропии, не угадываемо). Live-проверка bypass'a в server.ts:
    // CLOSED_BETA middleware принимает любой code из validInviteCodes(db).
    let inviteUrl: string | undefined;
    if (isB2B && !isDuplicate) {
      try {
        const { randomBytes } = await import("crypto");
        const code = randomBytes(6).toString("hex");
        db.prepare(`
          INSERT INTO invite_codes (code, email, source, created_at)
          VALUES (?, ?, ?, datetime('now'))
        `).run(code, data.email, data.source);
        const appUrl = process.env.APP_URL || "https://ardesign.by";
        inviteUrl = `${appUrl}/?invite=${code}`;
      } catch (e) {
        // таблица invite_codes может ещё не существовать (миграция) —
        // не валим заявку, лид всё равно сохраняется + Telegram-нотификация.
        console.warn("[leads] invite-code gen skipped:", (e as Error).message);
      }
    }

    // Telegram уведомление — fire-and-forget. Шлём ДАЖЕ на дубль с пометкой
    // «повторная попытка», чтобы founder видел упорство магазина и мог
    // самому связаться вне очереди. Для новых B2B-лидов вкладываем
    // персональный инвайт — founder его сразу пересылает магазину.
    notifyNewLead({
      email:        data.email,
      source:       data.source,
      phone:        isB2B ? data.phone        : undefined,
      company_name: isB2B ? data.company_name : undefined,
      unp:          isB2B ? data.unp          : undefined,
      duplicate:    isDuplicate,
      inviteUrl,
    }).catch(() => {});

    res.status(200).json({ ok: true, duplicate: isDuplicate });
  });

  return router;
}
