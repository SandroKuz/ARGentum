/**
 * /api/inquiries — buyer contacts seller about a product.
 * Sends email to the product's seller; rate-limited to prevent spam.
 */
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import type { RouteDeps, AuthRequest } from "./_types.js";
import { sendInquiry } from "../lib/email.js";
import { notifyInquiry } from "../lib/telegram.js";

export function inquiryRouter({ db, parseId }: RouteDeps) {
  const router = Router();

  const limiter = rateLimit({
    windowMs: 60 * 60 * 1000,   // 1 hour
    max: 5,
    message: { error: "Too many inquiries, please wait before sending more" },
  });

  // POST /api/inquiries
  // Body: { product_id, name, contact, message }
  router.post("/", limiter, (req: AuthRequest, res) => {
    const productId = parseId(req.body.product_id);
    if (!productId) return res.status(400).json({ error: "product_id required" });

    const name    = typeof req.body.name    === "string" ? req.body.name.trim().slice(0, 100)    : "";
    const contact = typeof req.body.contact === "string" ? req.body.contact.trim().slice(0, 200)  : "";
    const message = typeof req.body.message === "string" ? req.body.message.trim().slice(0, 1000) : "";

    if (!name || !contact) return res.status(400).json({ error: "name and contact required" });

    const product = db.prepare(`
      SELECT p.name, p.id, p.category, u.email as seller_email
      FROM products p JOIN users u ON u.id = p.seller_id
      WHERE p.id = ? AND p.is_active = 1
    `).get(productId) as { name: string; id: number; category: string; seller_email: string } | undefined;

    if (!product) return res.status(404).json({ error: "Product not found" });

    const inquiryData = {
      productName: product.name,
      productId: product.id,
      buyerName: name,
      buyerContact: contact,
      message: message || "Покупатель не оставил сообщение",
    };

    // Fire and forget — email + Telegram, neither blocks the response
    sendInquiry(product.seller_email, inquiryData).catch(() => {});
    notifyInquiry(inquiryData).catch(() => {});

    res.json({ ok: true });
  });

  return router;
}
