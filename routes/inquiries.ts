/**
 * /api/inquiries — buyer contacts seller about a product.
 * Sends email to the product's seller; rate-limited to prevent spam.
 */
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import type { RouteDeps, AuthRequest } from "./_types.js";
import { sendInquiry } from "../lib/email.js";
import { notifyInquiry } from "../lib/telegram.js";
import { trackFunnel, parseSource } from "../lib/funnel.js";

export function inquiryRouter({ db, parseId }: RouteDeps) {
  const router = Router();

  const limiter = rateLimit({
    windowMs: 60 * 60 * 1000,   // 1 hour
    // 20/час на IP: при 5 покупатели за общим IP мобильного оператора (CGNAT)
    // упирались в лимит, не отправив ни одной своей заявки.
    max: 20,
    message: { error: "Слишком много заявок подряд — попробуйте через час" },
  });

  // POST /api/inquiries
  // Body: { product_id, name, contact, message }
  router.post("/", limiter, (req: AuthRequest, res) => {
    const productId = parseId(req.body.product_id);
    if (!productId) return res.status(400).json({ error: "product_id required" });

    const name    = typeof req.body.name    === "string" ? req.body.name.trim().slice(0, 100)    : "";
    const contact = typeof req.body.contact === "string" ? req.body.contact.trim().slice(0, 200)  : "";
    const message = typeof req.body.message === "string" ? req.body.message.trim().slice(0, 1000) : "";

    if (!contact) return res.status(400).json({ error: "Укажите телефон или email" });
    // Канал и услуги — только из белого списка (никакого свободного текста).
    const CHANNEL_RU: Record<string, string> = { call: "звонок", telegram: "Telegram", viber: "Viber" };
    const SERVICE_RU: Record<string, string> = { measure: "замер", delivery: "доставка", install: "монтаж" };
    const channelRu = CHANNEL_RU[String(req.body.channel)] ?? null;
    const servicesRu = Array.isArray(req.body.services)
      ? [...new Set((req.body.services as unknown[]).map(x => SERVICE_RU[String(x)]).filter(Boolean))]
      : [];
    const extras = [
      channelRu ? `Связаться: ${channelRu}` : "",
      servicesRu.length ? `Нужно: ${servicesRu.join(", ")}` : "",
    ].filter(Boolean).join("\n");
    const fullMessage = [extras, message].filter(Boolean).join("\n\n");
    const buyerName = name || "Без имени";
    // 99-З: без явного согласия персональные данные не принимаем и не передаём
    // продавцу. Галочка в InquiryModal не отмечена по умолчанию.
    if (req.body.consent !== true) return res.status(400).json({ error: "Нужно согласие на обработку и передачу данных продавцу" });

    const product = db.prepare(`
      SELECT p.name, p.id, p.category, p.seller_id, u.email as seller_email, u.telegram_id as seller_tg
      FROM products p JOIN users u ON u.id = p.seller_id
      WHERE p.id = ? AND p.is_active = 1
    `).get(productId) as { name: string; id: number; category: string; seller_id: number; seller_email: string; seller_tg: number | null } | undefined;

    if (!product) return res.status(404).json({ error: "Product not found" });

    // Персистим заявку — нужна для воронки конверсии в кабинете продавца
    // (AR-просмотр → заявка → продажа). Не блокирует ответ при сбое.
    try {
      db.prepare(
        "INSERT INTO inquiries (product_id, seller_id, buyer_name, buyer_contact, message) VALUES (?, ?, ?, ?, ?)"
      ).run(product.id, product.seller_id, buyerName, contact, fullMessage || null);
    } catch { /* воронка не критична для отправки заявки */ }
    trackFunnel(db, req.sessionId, product.id, "inquiry", parseSource(req.body.src));

    const inquiryData = {
      productName: product.name,
      productId: product.id,
      buyerName,
      buyerContact: contact,
      message: fullMessage || "Покупатель не оставил сообщение",
    };

    // Fire and forget — email + Telegram, neither blocks the response
    sendInquiry(product.seller_email, inquiryData).catch(() => {});
    // Продавцу — напрямую в Telegram, если он входил через бота (telegram_id);
    // основателю — копия: в пилоте он следит, чтобы ни одна заявка не потерялась.
    if (product.seller_tg) notifyInquiry({ ...inquiryData, sellerChatId: String(product.seller_tg) }).catch(() => {});
    notifyInquiry(inquiryData).catch(() => {});

    res.json({ ok: true });
  });

  return router;
}
