/**
 * BePaid / ЕРИП payment integration.
 *
 * BePaid sandbox: https://sandbox.bepaid.by
 * Production:     https://checkout.bepaid.by
 *
 * Flow:
 *   1. POST /api/payments/create or /buy-credits
 *      → insert payment_orders row (status=pending)
 *      → call BePaid checkout API → return checkout_url
 *   2. User redirects to checkout_url, completes payment on bepaid.by
 *   3. BePaid POSTs to /api/payments/webhook (raw body, hmac-sha256 verified)
 *   4. Webhook validates:
 *        - HMAC against raw bytes (no re-serialisation bypass)
 *        - event_uid not seen before (idempotency, replay protection)
 *        - order_id exists in payment_orders + amount + currency match
 *      → marks order paid, grants Pro/credits in a single SQL transaction.
 *
 * All amounts are stored in kopecks (BYN minor units) — BePaid expects
 * amount as integer minor units, this avoids float drift.
 */
import { Router } from "express";
import { createHmac, randomUUID, timingSafeEqual } from "crypto";
import { rateLimit } from "express-rate-limit";
import type { RouteDeps, AuthRequest } from "./_types.js";
import { audit, clientIp } from "../lib/audit.js";
import { sendPlanUpgrade } from "../lib/email.js";
import { notifyPayment } from "../lib/telegram.js";
import { CREDIT_PACKS as PRICING_PACKS, PRO_PLAN } from "../src/lib/pricing.js";

const payLimiter = rateLimit({ windowMs: 60 * 1000, max: 5, message: { error: "Too many payment requests" } });

const BEPAID_API_URL = process.env.NODE_ENV === "production"
  ? "https://checkout.bepaid.by/ctp/api/checkouts"
  : "https://sandbox.bepaid.by/ctp/api/checkouts";

const PRO_DAYS = 30;
const CURRENCY = "BYN" as const; // post-2016 BYN — NOT the old BYR

// Тарифы — единый источник в src/lib/pricing.ts (импортируется и фронтом),
// цены там в рублях; здесь переводим в копейки (× 100) для BePaid.
const PRO_PRICE_BYN = PRO_PLAN.priceByn * 100; // в копейках

const CREDIT_PACKS = PRICING_PACKS.map(p => ({
  id: p.id,
  views: p.views,
  price_byn: p.priceByn * 100, // в копейках
  label: p.label,
})) as ReadonlyArray<{ id: string; views: number; price_byn: number; label: string }>;

interface PaymentOrderRow {
  id: string;
  user_id: number;
  kind: "pro" | "credits";
  pack_size: number | null;
  amount: number;
  currency: string;
  status: "pending" | "paid" | "failed";
}

async function createBePaydCheckout(
  shopId: string, shopKey: string,
  order: { id: string; amount: number; description: string },
  successUrl: string,
): Promise<string> {
  const credentials = Buffer.from(`${shopId}:${shopKey}`).toString("base64");
  const r = await fetch(BEPAID_API_URL, {
    method: "POST",
    headers: { Authorization: `Basic ${credentials}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      checkout: {
        transaction_type: "payment",
        order: { currency: CURRENCY, ...order },
        settings: {
          success_url: successUrl,
          decline_url: successUrl.replace(/\?.*/, "") + "?error=1",
          fail_url:    successUrl.replace(/\?.*/, "") + "?error=1",
          notification_url: `${process.env.API_URL || process.env.APP_URL || "https://ardesign.by"}/api/payments/webhook`,
          language: "ru",
        },
      },
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!r.ok) {
    const text = await r.text().catch(() => "");
    console.error("[BePaid] checkout API rejected:", r.status, text.slice(0, 200));
    throw new Error("Платёжная система недоступна. Попробуйте позже.");
  }
  const data = await r.json() as { checkout: { redirect_url: string } };
  return data.checkout.redirect_url;
}

export function paymentsRouter({ db, authenticate, BEPAID_SHOP_ID, BEPAID_SHOP_KEY }: RouteDeps) {
  const router = Router();

  // Generate a globally-unique, unguessable order_id. Includes the user id
  // so we can sanity-check ownership in the webhook even before the DB lookup.
  function newOrderId(kind: "pro" | "credits", userId: number) {
    return `${kind}_${userId}_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
  }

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
        message: `Пакет «${pack.label}» (${pack.views} AR просмотров) скоро будет доступен. Свяжитесь: admin@ardesign.by`,
      });
    }

    const orderId = newOrderId("credits", user.id);
    db.prepare(`
      INSERT INTO payment_orders (id, user_id, kind, pack_size, amount, currency)
      VALUES (?, ?, 'credits', ?, ?, ?)
    `).run(orderId, user.id, pack.views, pack.price_byn, CURRENCY);

    try {
      const url = await createBePaydCheckout(
        BEPAID_SHOP_ID, BEPAID_SHOP_KEY,
        { id: orderId, amount: pack.price_byn, description: `ARdesign ${pack.label} — ${pack.views} AR просмотров` },
        `${returnBase}/billing?success=credits&n=${pack.views}`,
      );
      audit(db, { userId: user.id, action: "checkout_credits", target: orderId, ip: clientIp(req as Parameters<typeof clientIp>[0]) });
      res.json({ checkout_url: url });
    } catch (e) {
      db.prepare("UPDATE payment_orders SET status='failed' WHERE id = ?").run(orderId);
      res.status(502).json({ error: (e as Error).message });
    }
  });

  // POST /api/payments/create — initiate Pro subscription checkout
  router.post("/create", payLimiter, authenticate, async (req: AuthRequest, res) => {
    const user = req.user!;
    const returnBase = process.env.APP_URL || "http://localhost:5173";

    if (!BEPAID_SHOP_ID || !BEPAID_SHOP_KEY) {
      return res.json({
        checkout_url: `${returnBase}/billing?demo=1`,
        demo: true,
        message: "Оплата скоро будет доступна. Свяжитесь: admin@ardesign.by",
      });
    }

    const orderId = newOrderId("pro", user.id);
    db.prepare(`
      INSERT INTO payment_orders (id, user_id, kind, amount, currency)
      VALUES (?, ?, 'pro', ?, ?)
    `).run(orderId, user.id, PRO_PRICE_BYN, CURRENCY);

    try {
      const url = await createBePaydCheckout(
        BEPAID_SHOP_ID, BEPAID_SHOP_KEY,
        { id: orderId, amount: PRO_PRICE_BYN, description: "ARdesign Pro — 30 дней безлимитных AR просмотров" },
        `${returnBase}/billing?success=1`,
      );
      audit(db, { userId: user.id, action: "checkout_pro", target: orderId, ip: clientIp(req as Parameters<typeof clientIp>[0]) });
      res.json({ checkout_url: url });
    } catch (e) {
      db.prepare("UPDATE payment_orders SET status='failed' WHERE id = ?").run(orderId);
      res.status(502).json({ error: (e as Error).message });
    }
  });

  // POST /api/payments/webhook — BePaid payment confirmation (no rate limit — external service)
  // NOTE: Express is configured to pass raw Buffer body for this route (server.ts:483)
  //       so HMAC is verified against exact bytes received, not re-serialised JSON.
  router.post("/webhook", async (req, res) => {
    if (!BEPAID_SHOP_KEY) return res.sendStatus(200);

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

    // BePaid sandbox docs ambiguous: signature может прийти в HTTP-header ИЛИ
    // в body.signature. Поддерживаем оба — какой бы вариант ни прислала
    // bepaid.by в проде. HMAC всегда считается над raw bytes, ключ секретный,
    // подделка без ключа невозможна в обеих формах.
    const headerSig = String(
      req.headers["x-webhook-signature"]
      ?? req.headers["x-signature"]
      ?? req.headers["x-bepaid-signature"]
      ?? "",
    );
    const providedSig = headerSig || body.signature || "";
    const expected = createHmac("sha256", BEPAID_SHOP_KEY).update(rawBody).digest("hex");

    // timingSafeEqual требует одинаковую длину — иначе throw → 401.
    // Используем для защиты от timing attack (детектирующего длину prefix-match).
    const sigOk = (() => {
      if (!providedSig || providedSig.length !== expected.length) return false;
      try {
        return timingSafeEqual(Buffer.from(providedSig, "hex"), Buffer.from(expected, "hex"));
      } catch { return false; }
    })();
    if (!sigOk) {
      console.error("[BePaid] Webhook signature mismatch", { from: headerSig ? "header" : (body.signature ? "body" : "none") });
      return res.sendStatus(401);
    }

    const tx = body.transaction;
    if (!tx) return res.sendStatus(400);

    // Replay protection — same event_uid processed at most once
    const eventUid = tx.uid;
    if (!eventUid) return res.sendStatus(400);
    const alreadyProcessed = db.prepare(
      "SELECT 1 FROM webhook_received WHERE event_uid = ?"
    ).get(eventUid);
    if (alreadyProcessed) return res.sendStatus(200);

    // Look up the order WE created — never trust the order_id alone.
    const orderId = tx.order?.id ?? "";
    const order = db.prepare(
      "SELECT id, user_id, kind, pack_size, amount, currency, status FROM payment_orders WHERE id = ?"
    ).get(orderId) as PaymentOrderRow | undefined;

    if (!order) {
      console.warn("[BePaid] Webhook order_id not found in payment_orders:", orderId);
      // ACK so BePaid stops retrying — but DON'T grant anything.
      db.prepare("INSERT OR IGNORE INTO webhook_received (event_uid) VALUES (?)").run(eventUid);
      return res.sendStatus(200);
    }

    // Idempotency at the order level too: don't double-grant if a paid order
    // gets a duplicate webhook with a fresh uid for whatever reason.
    if (order.status === "paid") {
      db.prepare("INSERT OR IGNORE INTO webhook_received (event_uid) VALUES (?)").run(eventUid);
      return res.sendStatus(200);
    }

    if (tx.status !== "successful") {
      // Mark as failed for audit, ack the event
      db.transaction(() => {
        db.prepare("INSERT INTO webhook_received (event_uid) VALUES (?)").run(eventUid);
        db.prepare("UPDATE payment_orders SET status='failed' WHERE id = ?").run(order.id);
      })();
      audit(db, { userId: order.user_id, action: "payment_failed", target: `${order.id}:${tx.status}` });
      return res.sendStatus(200);
    }

    // Defence in depth: BePaid sends back the amount it actually charged.
    // Reject any mismatch (e.g. tampered checkout link with smaller amount).
    if (Number(tx.amount) !== order.amount || (tx.currency && tx.currency !== order.currency)) {
      console.error(
        "[BePaid] Amount/currency mismatch — order=%s expected=%d %s got=%s %s",
        order.id, order.amount, order.currency, tx.amount, tx.currency,
      );
      db.transaction(() => {
        db.prepare("INSERT INTO webhook_received (event_uid) VALUES (?)").run(eventUid);
        db.prepare("UPDATE payment_orders SET status='failed' WHERE id = ?").run(order.id);
      })();
      audit(db, { userId: order.user_id, action: "payment_amount_mismatch", target: order.id });
      return res.sendStatus(200);
    }

    // ── All checks passed: grant entitlement atomically. ─────────────────
    if (order.kind === "pro") {
      const planEndsAt = new Date();
      planEndsAt.setDate(planEndsAt.getDate() + PRO_DAYS);
      db.transaction(() => {
        db.prepare("INSERT INTO webhook_received (event_uid) VALUES (?)").run(eventUid);
        db.prepare("UPDATE payment_orders SET status='paid', paid_at=CURRENT_TIMESTAMP WHERE id = ?").run(order.id);
        db.prepare("UPDATE users SET plan = 'pro', plan_ends_at = ?, ar_credits = ar_credits + 999 WHERE id = ?")
          .run(planEndsAt.toISOString(), order.user_id);
      })();
      audit(db, { userId: order.user_id, action: "plan_upgrade", target: `pro:${planEndsAt.toISOString()}` });
      const userRow = db.prepare("SELECT email FROM users WHERE id = ?").get(order.user_id) as { email: string } | undefined;
      if (userRow) {
        sendPlanUpgrade(userRow.email, planEndsAt.toISOString()).catch(() => {});
        notifyPayment({ email: userRow.email, amount: tx.amount, currency: tx.currency ?? CURRENCY }).catch(() => {});
      }
    } else if (order.kind === "credits" && order.pack_size) {
      db.transaction(() => {
        db.prepare("INSERT INTO webhook_received (event_uid) VALUES (?)").run(eventUid);
        db.prepare("UPDATE payment_orders SET status='paid', paid_at=CURRENT_TIMESTAMP WHERE id = ?").run(order.id);
        db.prepare("UPDATE users SET ar_credits = ar_credits + ? WHERE id = ?").run(order.pack_size, order.user_id);
      })();
      audit(db, { userId: order.user_id, action: "credits_purchased", target: `${order.pack_size}` });
      const userRow = db.prepare("SELECT email FROM users WHERE id = ?").get(order.user_id) as { email: string } | undefined;
      if (userRow) {
        notifyPayment({ email: userRow.email, amount: tx.amount, currency: tx.currency ?? CURRENCY }).catch(() => {});
      }
    }

    res.sendStatus(200);
  });

  return router;
}
