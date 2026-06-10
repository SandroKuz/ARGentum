/**
 * Lead-magnet email captures (pre-launch waitlist + AR-оценщик landing).
 *
 * POST /api/leads — anonymous, rate-limited, idempotent on (email, source).
 *   Body: { email: string, source: string, consent?: boolean }
 *   - email validated as RFC 5321 lower-bounded
 *   - source bounded ("ar-evaluator" | "waitlist" | "newsletter" — open enum
 *     so growth experiments don't need migration; we filter at query time)
 *   - consent must be true (99-З — explicit opt-in for marketing emails)
 *
 * Returns 200 on success/duplicate (idempotent — duplicate isn't an error).
 * Returns 422 on validation failure, 429 if rate-limited.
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

const LeadSchema = z.object({
  email: z.string().trim().email().max(254).toLowerCase(),
  source: z.string().trim().min(1).max(40).regex(/^[a-z0-9-]+$/i, "ASCII slug only"),
  consent: z.literal(true, { error: "Необходимо согласие на обработку e-mail для рассылки (99-З)" }),
});

export function leadsRouter({ db }: RouteDeps) {
  const router = Router();

  router.post("/", leadLimiter, (req, res) => {
    const parsed = LeadSchema.safeParse(req.body);
    if (!parsed.success) {
      const detail = parsed.error.issues[0]?.message ?? "Validation failed";
      return res.status(422).json({ error: detail });
    }
    const { email, source } = parsed.data;
    const ip = clientIp(req as Parameters<typeof clientIp>[0]);

    // INSERT OR IGNORE — duplicates are not errors. We log only the first capture
    // so a/b tests can attribute first-touch correctly.
    const result = db.prepare(`
      INSERT OR IGNORE INTO leads (email, source, consent)
      VALUES (?, ?, 1)
    `).run(email, source);

    if (result.changes > 0) {
      audit(db, { action: "lead_capture", target: source, ip });
      // Fire-and-forget — никогда не блокирует ответ. Без TELEGRAM_BOT_TOKEN /
      // TELEGRAM_CHAT_ID просто молчаливый no-op (см. lib/telegram.ts).
      notifyNewLead({ email, source }).catch(() => {});
    }
    res.status(200).json({ ok: true });
  });

  return router;
}
