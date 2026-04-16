/**
 * BePaid / ЕРИП payment integration.
 *
 * BePaid sandbox: https://sandbox.bepaid.by
 * Production:     https://checkout.bepaid.by
 *
 * Flow:
 *   1. POST /api/payments/create  → creates BePaid checkout token → returns checkout_url
 *   2. User redirects to checkout_url on bepaid.by
 *   3. BePaid calls POST /api/payments/webhook (hmac-sha256 verified)
 *   4. On success: user plan set to "pro", plan_ends_at = now + 30 days
 */
import { Router } from "express";
import { createHmac } from "crypto";
import { rateLimit } from "express-rate-limit";
import type { RouteDeps, AuthRequest } from "./_types.js";
import { audit, clientIp } from "../lib/audit.js";
import { sendPlanUpgrade } from "../lib/email.js";
import { notifyPayment } from "../lib/telegram.js";

const payLimiter = rateLimit({ windowMs: 60 * 1000, max: 5, message: { error: "Too many payment requests" } });

const BEPAID_API_URL = process.env.NODE_ENV === "production"
  ? "https://checkout.bepaid.by/ctp/api/checkouts"
  : "https://sandbox.bepaid.by/ctp/api/checkouts";

const PRO_PRICE_BYN = 20_00; // in kopecks (20.00 BYN)
const PRO_DAYS = 30;

// Credit packs — pay once, get N AR views (SaaS access model, not subscription)
const CREDIT_PACKS = [
  { id: "s", views: 20,  price_byn: 3_00,  label: "Старт" },
  { id: "m", views: 100, price_byn: 10_00, label: "Стандарт" },
  { id: "l", views: 500, price_byn: 35_00, label: "Бизнес" },
] as const;

export function paymentsRouter({ db, authenticate, BEPAID_SHOP_ID, BEPAID_SHOP_KEY }: RouteDeps) {
  const router = Router();

  // GET /api/payments/packs — available credit packs
  router.get("/packs", (_req, res) => {
    res.json(CREDIT_PACKS.map(p => ({
      id: p.id, views: p.views, label: p.label,
      price_byn: p.price_byn / 100,
    })));
  });

  // POST /api/payments/buy-credits — buy a credit pack
  router.post("/buy-credits", payLimiter, authenticate, async (req: AuthRequest, res) => {
    const user = req.user!;
    const pack = CREDIT_PACKS.find(p => p.id === req.body.pack_id);
    if (!pack) return res.status(400).json({ error: "Неверный пакет" });

    const returnBase = process.env.APP_URL || "http://localhost:5173";
    if (!BEPAID_SHOP_ID || !BEPAID_SHOP_KEY) {
      return res.json({
        checkout_url: `${returnBase}/billing?demo=1`,
        demo: true,
        message: `Пакет «${pack.label}» (${pack.views} AR просмотров) скоро будет доступен. Свяжитесь: pay@ardesign.by`,
      });
    }

    const orderId = `credits_${pack.views}_${user.id}_${Date.now()}`;
    try {
      const payload = {
        checkout: {
          transaction_type: "payment",
          order: {
            id: orderId,
            currency: "BYR",
            amount: pack.price_byn,
            description: `ARdesign ${pack.label} — ${pack.views} AR просмотров`,
          },
          settings: {
            success_url: `${returnBase}/billing?success=credits&n=${pack.views}`,
            decline_url:  `${returnBase}/billing?error=1`,
            fail_url:     `${returnBase}/billing?error=1`,
            notification_url: `${process.env.API_URL || "http://localhost:3000"}/api/payments/webhook`,
            language: "ru",
          },
          customer: { email: req.body.email || undefined },
        },
      };
      const credentials = Buffer.from(`${BEPAID_SHOP_ID}:${BEPAID_SHOP_KEY}`).toString("base64");
      const r = await fetch(BEPAID_API_URL, {
        method: "POST",
        headers: { "Authorization": `Basic ${credentials}`, "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10000),
      });
      if (!r.ok) return res.status(502).json({ error: "Платёжная система недоступна. Попробуйте позже." });
      const data = await r.json() as { checkout: { redirect_url: string } };
      res.json({ checkout_url: data.checkout.redirect_url });
    } catch {
      res.status(502).json({ error: "Платёжная система недоступна. Попробуйте позже." });
    }
  });

  // POST /api/payments/create — initiate Pro subscription checkout
  router.post("/create", payLimiter, authenticate, async (req: AuthRequest, res) => {
    const user = req.user!;
    const returnBase = process.env.APP_URL || "http://localhost:5173";

    if (!BEPAID_SHOP_ID || !BEPAID_SHOP_KEY) {
      // No credentials yet — return a demo response so the UI can be tested
      return res.json({
        checkout_url: `${returnBase}/billing?demo=1`,
        demo: true,
        message: "Оплата скоро будет доступна. Свяжитесь: pay@ardesign.by",
      });
    }

    const orderId = `pro_${user.id}_${Date.now()}`;

    try {
      const payload = {
        checkout: {
          transaction_type: "payment",
          order: {
            id: orderId,
            currency: "BYR",
            amount: PRO_PRICE_BYN,
            description: "ARdesign Pro — 30 дней безлимитных AR просмотров",
          },
          settings: {
            success_url: `${returnBase}/billing?success=1`,
            decline_url:  `${returnBase}/billing?error=1`,
            fail_url:     `${returnBase}/billing?error=1`,
            notification_url: `${process.env.API_URL || "http://localhost:3000"}/api/payments/webhook`,
            language: "ru",
          },
          customer: { email: req.body.email || undefined },
        },
      };

      const credentials = Buffer.from(`${BEPAID_SHOP_ID}:${BEPAID_SHOP_KEY}`).toString("base64");
      const r = await fetch(BEPAID_API_URL, {
        method: "POST",
        headers: {
          "Authorization": `Basic ${credentials}`,
          "Content-Type": "application/json",
          "Accept": "application/json",
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10000),
      });

      if (!r.ok) {
        const err = await r.json().catch(() => ({}));
        console.error("[BePaid] Checkout error:", err);
        return res.status(502).json({ error: "Платёжная система недоступна. Попробуйте позже." });
      }

      const data = await r.json() as { checkout: { redirect_url: string } };
      res.json({ checkout_url: data.checkout.redirect_url });
    } catch (e) {
      console.error("[BePaid] Network error:", e);
      res.status(502).json({ error: "Платёжная система недоступна. Попробуйте позже." });
    }
  });

  // POST /api/payments/webhook — BePaid payment confirmation (no rate limit — external service)
  // NOTE: Express is configured to pass raw Buffer body for this route (see server.ts)
  //       so that HMAC is verified against exact bytes received, not re-serialised JSON.
  router.post("/webhook", async (req, res) => {
    if (!BEPAID_SHOP_KEY) return res.sendStatus(200);

    // req.body is a raw Buffer (express.raw middleware in server.ts)
    const rawBody = req.body as Buffer;
    let body: {
      transaction?: {
        uid: string; status: string; amount: number; currency: string;
        order?: { id: string };
      };
      signature?: string;
    };
    try {
      body = JSON.parse(rawBody.toString("utf-8"));
    } catch {
      return res.sendStatus(400);
    }

    // Verify HMAC against raw bytes — prevents non-deterministic re-serialisation bypass
    const expected = createHmac("sha256", BEPAID_SHOP_KEY).update(rawBody).digest("hex");
    if (body.signature !== expected) {
      console.error("[BePaid] Webhook signature mismatch");
      return res.sendStatus(401);
    }

    const tx = body.transaction;
    if (!tx || tx.status !== "successful") return res.sendStatus(200);

    // Idempotency: prevent replay attacks — one UID processed exactly once
    const eventUid = tx.uid;
    if (!eventUid) return res.sendStatus(400);
    const alreadyProcessed = db.prepare(
      "SELECT 1 FROM webhook_received WHERE event_uid = ?"
    ).get(eventUid);
    if (alreadyProcessed) return res.sendStatus(200); // idempotent

    // Parse orderId — two formats:
    //   "pro_{userId}_{ts}"          → Pro plan upgrade
    //   "credits_{views}_{userId}_{ts}" → Credit pack purchase
    const orderId = tx.order?.id ?? "";
    let userId: number | null = null;
    let creditsToAdd = 0;
    let isPro = false;

    if (orderId.startsWith("credits_")) {
      const parts = orderId.split("_"); // ["credits", views, userId, ts]
      creditsToAdd = Number(parts[1]);
      userId = Number(parts[2]);
    } else if (orderId.startsWith("pro_")) {
      const parts = orderId.split("_"); // ["pro", userId, ts]
      userId = Number(parts[1]);
      isPro = true;
    }

    if (!userId || isNaN(userId)) return res.sendStatus(200);

    if (isPro) {
      const planEndsAt = new Date();
      planEndsAt.setDate(planEndsAt.getDate() + PRO_DAYS);
      db.transaction(() => {
        db.prepare("INSERT INTO webhook_received (event_uid) VALUES (?)").run(eventUid);
        db.prepare("UPDATE users SET plan = 'pro', plan_ends_at = ?, ar_credits = ar_credits + 999 WHERE id = ?")
          .run(planEndsAt.toISOString(), userId);
      })();
      audit(db, { userId, action: "plan_upgrade", target: `pro:${planEndsAt.toISOString()}` });
      const userRow = db.prepare("SELECT email FROM users WHERE id = ?").get(userId) as { email: string } | undefined;
      if (userRow) {
        sendPlanUpgrade(userRow.email, planEndsAt.toISOString()).catch(() => {});
        notifyPayment({ email: userRow.email, amount: tx.amount, currency: tx.currency ?? "BYN" }).catch(() => {});
      }
    } else if (creditsToAdd > 0) {
      db.transaction(() => {
        db.prepare("INSERT INTO webhook_received (event_uid) VALUES (?)").run(eventUid);
        db.prepare("UPDATE users SET ar_credits = ar_credits + ? WHERE id = ?").run(creditsToAdd, userId);
      })();
      audit(db, { userId, action: "credits_purchased", target: `${creditsToAdd}` });
      const userRow = db.prepare("SELECT email FROM users WHERE id = ?").get(userId) as { email: string } | undefined;
      if (userRow) {
        notifyPayment({ email: userRow.email, amount: tx.amount, currency: tx.currency ?? "BYN" }).catch(() => {});
      }
    }

    res.sendStatus(200);
  });

  return router;
}
