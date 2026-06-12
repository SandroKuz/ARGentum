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

/** Founder chat id — куда падают все уведомления (заявки, оплаты, DM боту). */
export function founderChatId(): string { return CHAT_ID; }
export function botConfigured(): boolean { return !!BOT_TOKEN; }

/** Публичная отправка произвольного текста в произвольный chat (для webhook'а:
 *  forward DM магазина founder'у + автоответ магазину). */
export async function sendTelegram(chatId: string | number, text: string): Promise<boolean> {
  if (!BOT_TOKEN || !chatId) return false;
  try {
    const r = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true }),
      signal: AbortSignal.timeout(5000),
    });
    const json = await r.json() as TgResult & { description?: string; error_code?: number };
    if (!json.ok) console.warn("[telegram] sendTelegram failed:", json.error_code ?? "?", json.description ?? "");
    return !!json.ok;
  } catch (e) {
    console.warn("[telegram] sendTelegram network/timeout:", (e as Error).message);
    return false;
  }
}

async function sendTg(chatId: string, text: string): Promise<void> {
  // Громко логируем причину пропуска отправки — это №1 источник «заявка
  // пришла, а уведомление нет». Раньше silent return → founder в проде
  // часами не понимал, что TELEGRAM_BOT_TOKEN не выставлен. journalctl -u
  // ardesign теперь сразу покажет причину.
  if (!BOT_TOKEN)  { console.warn("[telegram] skip: TELEGRAM_BOT_TOKEN not set in env"); return; }
  if (!chatId)     { console.warn("[telegram] skip: chat_id empty — set TELEGRAM_CHAT_ID"); return; }
  try {
    const r = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: "HTML",
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(5000),
    });
    const json = await r.json() as TgResult & { description?: string; error_code?: number };
    if (!json.ok) {
      // Типичные причины: bot не имеет прав писать пользователю (тот не нажал
      // /start), chat_id неверный, токен от другого бота. Сообщение Telegram
      // обычно человекочитаемое — логируем его как есть.
      console.warn("[telegram] sendMessage failed:", json.error_code ?? "?", json.description ?? "(no description)");
    }
  } catch (e) {
    console.warn("[telegram] network/timeout:", (e as Error).message);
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

/** Notify admin about new lead capture.
    «b2b-seller» — полная заявка магазина: email + phone + company + УНП.
    «ar-evaluator» / «waitlist» — light email-capture, остальные поля undefined.
    duplicate=true — повторная заявка по тому же УНП / (email,source) — флагируем,
    чтобы founder видел упорство магазина и мог взять вне очереди. */
export async function notifyNewLead(opts: {
  email: string;
  source: string;
  phone?: string;
  company_name?: string;
  unp?: string;
  duplicate?: boolean;
}): Promise<void> {
  if (!CHAT_ID) return;

  const isB2B = opts.source === "b2b-seller";
  const baseLabel = isB2B                       ? "🏢 ЗАЯВКА от магазина"
                  : opts.source === "waitlist"  ? "📋 Waitlist"
                  : `📨 Lead (${escHtml(opts.source)})`;
  const dupTag = opts.duplicate ? " · ⚠️ повторная" : "";

  const lines: string[] = [`<b>${baseLabel}${dupTag}</b>`];

  if (isB2B) {
    lines.push(
      `🏷 <b>${escHtml(opts.company_name ?? "—")}</b>`,
      `🆔 УНП: <code>${escHtml(opts.unp ?? "—")}</code>`,
      `📧 ${escHtml(opts.email)}`,
      `📞 <code>${escHtml(opts.phone ?? "—")}</code>`,
    );
  } else {
    lines.push(`📧 ${escHtml(opts.email)}`);
  }

  lines.push(`⏰ ${new Date().toLocaleString("ru-RU", { timeZone: "Europe/Minsk" })}`);

  if (isB2B) {
    lines.push(
      ``,
      `Ответить: <a href="mailto:${encodeURIComponent(opts.email)}">${escHtml(opts.email)}</a>`,
    );
    if (opts.unp) {
      lines.push(`Проверить юр.лицо: <a href="https://grp.gov.by/">grp.gov.by</a> · УНП ${escHtml(opts.unp)}`);
    }
  }

  await sendTg(CHAT_ID, lines.join("\n"));
}

function escHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
