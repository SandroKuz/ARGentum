/**
 * Transactional email helpers using Nodemailer.
 *
 * Env vars (all optional — no-op if missing):
 *   SMTP_HOST     — e.g. smtp.gmail.com
 *   SMTP_PORT     — default 587
 *   SMTP_USER     — sender account
 *   SMTP_PASS     — sender password / app-password
 *   SMTP_FROM     — "ARdesign <noreply@ardesign.by>"
 *
 * If SMTP_HOST is not set, all sends are silently skipped (dev mode).
 */
import nodemailer from "nodemailer";

const APP_URL  = process.env.APP_URL  || "https://ardesign.by";
const SMTP_FROM = process.env.SMTP_FROM || "ARdesign <noreply@ardesign.by>";

function createTransport() {
  if (!process.env.SMTP_HOST) return null;
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
}

async function send(opts: { to: string; subject: string; html: string }): Promise<void> {
  const transport = createTransport();
  if (!transport) return; // SMTP not configured — skip silently
  try {
    await transport.sendMail({ from: SMTP_FROM, ...opts });
  } catch (err) {
    console.error("[email] send failed:", err);
  }
}

// ── Templates ─────────────────────────────────────────────────────────────

export async function sendWelcome(to: string): Promise<void> {
  await send({
    to,
    subject: "Добро пожаловать в ARdesign!",
    html: `
      <div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:32px">
        <h1 style="color:#1a1a2e">Добро пожаловать в ARdesign ✨</h1>
        <p>Теперь вы можете примерять мебель и двери прямо у себя дома — до покупки.</p>
        <p>
          <a href="${APP_URL}/catalog" style="display:inline-block;background:#6c63ff;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">
            Открыть каталог →
          </a>
        </p>
        <p style="color:#666;font-size:13px">
          Вы получили 3 бесплатных AR-просмотра. Для безлимитного доступа перейдите на тариф Pro.
        </p>
        <hr style="border:none;border-top:1px solid #eee;margin:24px 0">
        <p style="color:#999;font-size:12px">ardesign.by — AR примерка интерьера</p>
      </div>`,
  });
}

export async function sendSellerNewProduct(
  sellerEmail: string,
  product: { name: string; id: number },
): Promise<void> {
  await send({
    to: sellerEmail,
    subject: `Товар «${product.name}» опубликован`,
    html: `
      <div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:32px">
        <h2 style="color:#1a1a2e">Ваш товар опубликован</h2>
        <p>Товар <strong>${product.name}</strong> успешно добавлен в каталог ARdesign.</p>
        <p>
          <a href="${APP_URL}/model/${product.id}" style="display:inline-block;background:#6c63ff;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">
            Посмотреть товар →
          </a>
        </p>
        <p style="color:#666;font-size:13px">
          Отслеживайте AR-просмотры и аналитику в личном кабинете.
        </p>
      </div>`,
  });
}

export async function sendInquiry(
  sellerEmail: string,
  inquiry: { productName: string; productId: number; buyerName: string; buyerContact: string; message: string },
): Promise<void> {
  await send({
    to: sellerEmail,
    subject: `Запрос от покупателя — «${inquiry.productName}»`,
    html: `
      <div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:32px">
        <h2 style="color:#1a1a2e">Новый запрос по товару</h2>
        <p>Покупатель интересуется вашим товаром <strong>${inquiry.productName}</strong>.</p>
        <table style="width:100%;border-collapse:collapse;margin:16px 0">
          <tr><td style="padding:8px;color:#666;width:120px">Имя</td><td style="padding:8px;font-weight:600">${inquiry.buyerName}</td></tr>
          <tr style="background:#f9f9f9"><td style="padding:8px;color:#666">Контакт</td><td style="padding:8px;font-weight:600">${inquiry.buyerContact}</td></tr>
          <tr><td style="padding:8px;color:#666;vertical-align:top">Сообщение</td><td style="padding:8px">${inquiry.message}</td></tr>
        </table>
        <p>
          <a href="${APP_URL}/model/${inquiry.productId}" style="display:inline-block;background:#0a84ff;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">
            Посмотреть товар →
          </a>
        </p>
        <p style="color:#999;font-size:12px">Ответьте покупателю напрямую на указанный контакт.</p>
      </div>`,
  });
}

export async function sendPlanUpgrade(to: string, planEndsAt: string): Promise<void> {
  const expires = new Date(planEndsAt).toLocaleDateString("ru-RU", {
    day: "numeric", month: "long", year: "numeric",
  });
  await send({
    to,
    subject: "ARdesign Pro активирован!",
    html: `
      <div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:32px">
        <h2 style="color:#1a1a2e">🎉 Подписка Pro активирована</h2>
        <p>Поздравляем! Вы получили <strong>безлимитный AR</strong> до <strong>${expires}</strong>.</p>
        <p>
          <a href="${APP_URL}/catalog" style="display:inline-block;background:#6c63ff;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600">
            Начать пользоваться →
          </a>
        </p>
        <p style="color:#666;font-size:13px">
          Если у вас есть вопросы, напишите нам: support@ardesign.by
        </p>
      </div>`,
  });
}
