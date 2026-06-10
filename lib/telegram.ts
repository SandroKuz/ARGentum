/**
 * Telegram notification helpers — server-side only.
 * Sends messages to a configured chat (seller or admin) via Bot API.
 *
 * Setup:
 *   1. @BotFather → /newbot → copy token → TELEGRAM_BOT_TOKEN
 *   2. Start chat with bot, get chat ID → TELEGRAM_CHAT_ID
 *   3. For per-seller notifications: store seller's chat_id in DB (future)
 */

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN ?? "";
const CHAT_ID   = process.env.TELEGRAM_CHAT_ID   ?? "";
const API_URL   = `https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`;

interface TgResult { ok: boolean }

async function sendTg(chatId: string, text: string): Promise<void> {
  if (!BOT_TOKEN || !chatId) return;
  try {
    await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: "HTML",
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(5000),
    }).then(r => r.json() as Promise<TgResult>);
  } catch {
    // Non-blocking — never fail the main request
  }
}

/** Notify admin/seller about a new buyer inquiry */
export async function notifyInquiry(opts: {
  productName: string;
  productId: number;
  buyerName: string;
  buyerContact: string;
  message: string;
  sellerChatId?: string;
}): Promise<void> {
  const target = opts.sellerChatId || CHAT_ID;
  if (!target) return;

  const text = [
    `🚪 <b>Новая заявка на дверь!</b>`,
    ``,
    `📦 Товар: <b>${escHtml(opts.productName)}</b>`,
    `🔗 <a href="https://ardesign.by/model/${opts.productId}">Открыть в ARdesign</a>`,
    ``,
    `👤 Покупатель: <b>${escHtml(opts.buyerName)}</b>`,
    `📞 Контакт: <code>${escHtml(opts.buyerContact)}</code>`,
    opts.message ? `💬 Сообщение: ${escHtml(opts.message)}` : ``,
    ``,
    `⏰ ${new Date().toLocaleString("ru-RU", { timeZone: "Europe/Minsk" })}`,
  ].filter(Boolean).join("\n");

  await sendTg(target, text);
}

/** Notify admin about new seller registration */
export async function notifyNewSeller(email: string): Promise<void> {
  if (!CHAT_ID) return;
  const text = `👔 <b>Новый продавец!</b>\n📧 ${escHtml(email)}\n⏰ ${new Date().toLocaleString("ru-RU", { timeZone: "Europe/Minsk" })}`;
  await sendTg(CHAT_ID, text);
}

/** Notify admin about successful payment */
export async function notifyPayment(opts: {
  email: string;
  amount: number;
  currency: string;
}): Promise<void> {
  if (!CHAT_ID) return;
  const text = [
    `💳 <b>Оплата получена!</b>`,
    `📧 ${escHtml(opts.email)}`,
    `💰 ${opts.amount / 100} ${opts.currency} — ARdesign Pro`,
    `⏰ ${new Date().toLocaleString("ru-RU", { timeZone: "Europe/Minsk" })}`,
  ].join("\n");
  await sendTg(CHAT_ID, text);
}

/** Notify admin about new product published by seller */
export async function notifyNewProduct(opts: {
  productName: string;
  productId: number;
  sellerEmail: string;
}): Promise<void> {
  if (!CHAT_ID) return;
  const text = [
    `📦 <b>Новый товар опубликован</b>`,
    `🚪 ${escHtml(opts.productName)}`,
    `👔 Продавец: ${escHtml(opts.sellerEmail)}`,
    `🔗 <a href="https://ardesign.by/model/${opts.productId}">Открыть</a>`,
  ].join("\n");
  await sendTg(CHAT_ID, text);
}

/** Notify admin about new lead capture (waitlist / b2b-seller form etc).
    Источник полезен для аналитики: «b2b-seller» → магазин хочет подключиться. */
export async function notifyNewLead(opts: { email: string; source: string }): Promise<void> {
  if (!CHAT_ID) return;
  const sourceLabel = opts.source === "b2b-seller" ? "🏢 ЗАЯВКА от магазина"
                    : opts.source === "waitlist"  ? "📋 Waitlist"
                    : `📨 Lead (${escHtml(opts.source)})`;
  const text = [
    `<b>${sourceLabel}</b>`,
    `📧 ${escHtml(opts.email)}`,
    `⏰ ${new Date().toLocaleString("ru-RU", { timeZone: "Europe/Minsk" })}`,
    opts.source === "b2b-seller" ? `\nОтветить: <a href="mailto:${encodeURIComponent(opts.email)}">${escHtml(opts.email)}</a>` : "",
  ].filter(Boolean).join("\n");
  await sendTg(CHAT_ID, text);
}

function escHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
