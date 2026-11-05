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
 *  forward DM магазина founder'у + автоответ магазину). Опционально —
 *  inline-клавиатура (кнопки под сообщением, как WhatsApp Business / CRM). */
export interface InlineButton { text: string; callback_data?: string; url?: string }
export async function sendTelegram(
  chatId: string | number,
  text: string,
  buttons?: InlineButton[][],
): Promise<boolean> {
  if (!BOT_TOKEN || !chatId) return false;
  // Defensive: фильтруем кнопки с URL, которые Telegram не примет.
  // Поддерживаются ТОЛЬКО https://, http://, tg://. Любые mailto: / tel: и
  // прочие приводят к 400 → НЕДОСТАВЛЕННАЯ ЗАЯВКА (founder узнаёт через
  // часы по логам). Лучше отправить без проблемной кнопки, чем потерять
  // уведомление целиком.
  const safeButtons = buttons?.map(row =>
    row.filter(b => {
      if (b.callback_data) return true;
      if (!b.url) return false;
      if (/^(https?|tg):/i.test(b.url)) return true;
      console.warn(`[telegram] inline-button URL отброшен (unsupported scheme): ${b.url}`);
      return false;
    }),
  ).filter(row => row.length > 0);
  try {
    const body: Record<string, unknown> = {
      chat_id: chatId, text, parse_mode: "HTML", disable_web_page_preview: true,
    };
    if (safeButtons?.length) body.reply_markup = { inline_keyboard: safeButtons };
    const r = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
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

/** Ответ на нажатие inline-кнопки — убирает «часики» на кнопке + опциональный
 *  тост сверху чата у founder'а. Обязателен по Telegram API после callback. */
export async function answerCallback(callbackId: string, text?: string): Promise<void> {
  if (!BOT_TOKEN || !callbackId) return;
  try {
    await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/answerCallbackQuery`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ callback_query_id: callbackId, text: text ?? "", show_alert: false }),
      signal: AbortSignal.timeout(5000),
    });
  } catch { /* non-blocking */ }
}

/** Перезаписать текст уже отправленного сообщения (после нажатия кнопки:
 *  «🏢 ЗАЯВКА» → «✅ Взято в работу · 15:46»). Убирает кнопки. */
export async function editMessageText(chatId: string | number, messageId: number, text: string): Promise<void> {
  if (!BOT_TOKEN || !chatId || !messageId) return;
  try {
    await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/editMessageText`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, message_id: messageId, text, parse_mode: "HTML", disable_web_page_preview: true }),
      signal: AbortSignal.timeout(5000),
    });
  } catch { /* non-blocking */ }
}

/**
 * Auto-setup webhook at server startup. Устраняет рассинхрон секретов:
 * приложение регистрирует webhook со СВОИМ ЖЕ значением TELEGRAM_WEBHOOK_SECRET
 * из process.env — точно тем же, которое будет проверять при входящих POST'ах.
 * Раньше: вручную curl setWebhook → секрет в URL отличался от env → 401 на каждый
 * апдейт. Теперь: достаточно задеплоить с правильным .env, остальное автоматом.
 *
 * Idempotent: вызов setWebhook на ТОТ ЖЕ URL+secret = no-op у Telegram'а.
 * Fire-and-forget: ошибки логируются, не валят процесс (Telegram может быть
 * недоступен временно — деплой не должен из-за этого падать).
 */
export async function setupBotWebhook(): Promise<void> {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET ?? "";
  const appUrl = process.env.APP_URL ?? "";
  if (!BOT_TOKEN) {
    console.warn("[telegram] auto-setup skipped: TELEGRAM_BOT_TOKEN not set");
    return;
  }
  if (!secret) {
    console.warn("[telegram] auto-setup skipped: TELEGRAM_WEBHOOK_SECRET not set (webhook accepts any → insecure, fix .env)");
    return;
  }
  if (!appUrl) {
    console.warn("[telegram] auto-setup skipped: APP_URL not set — нужен публичный URL сервера");
    return;
  }
  const webhookUrl = `${appUrl.replace(/\/$/, "")}/api/telegram/webhook`;
  const setUrl = `https://api.telegram.org/bot${BOT_TOKEN}/setWebhook`;
  try {
    const r = await fetch(setUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: webhookUrl,
        secret_token: secret,
        // Apple/Stripe-style: ловим нужные апдейты — сообщения + нажатия
        // inline-кнопок (callback_query для «✅ Взял в работу» на заявках).
        allowed_updates: ["message", "callback_query"],
        // drop_pending = false: 13/15 накопленных сообщений придут после
        // первого успешного коннекта (founder увидит «кто писал, пока чинили»).
        drop_pending_updates: false,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    const json = await r.json() as { ok: boolean; description?: string; result?: boolean };
    if (json.ok) {
      console.log(`[telegram] webhook auto-registered → ${webhookUrl}`);
    } else {
      console.warn(`[telegram] auto-setup failed: ${json.description ?? "(no description)"}`);
    }
  } catch (e) {
    console.warn(`[telegram] auto-setup network/timeout: ${(e as Error).message}`);
  }

  // Persistent command menu — кнопка «Menu» в чате с ботом + автодополнение по
  // «/». Так у пользователя ВСЕГДА есть навигация, не только после /start.
  try {
    await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/setMyCommands`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        commands: [
          { command: "start",   description: "🏠 Главное меню" },
          { command: "catalog", description: "🛋 Открыть каталог" },
          { command: "try",     description: "📸 Примерить свою вещь" },
          { command: "shop",    description: "🏪 Подключить магазин" },
        ],
      }),
      signal: AbortSignal.timeout(8000),
    });
    // Кнопка «Menu» слева от поля ввода открывает Web App (каталог).
    await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/setChatMenuButton`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        menu_button: { type: "web_app", text: "Каталог", web_app: { url: `${appUrl.replace(/\/$/, "")}/` } },
      }),
      signal: AbortSignal.timeout(8000),
    });
    console.log("[telegram] commands + menu button set");
  } catch (e) {
    console.warn(`[telegram] setMyCommands/menu failed: ${(e as Error).message}`);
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
    `📥 <b>Новая заявка от покупателя</b>`,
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
  /** Персональный invite-URL — попадает отдельной строкой в сообщение,
   *  founder одним копированием шлёт магазину. */
  inviteUrl?: string;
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

  // Персональный invite-URL — отдельная строка, кликабельная в Telegram.
  // Founder одним копированием шлёт магазину «вот ваша персональная ссылка
  // на закрытую бету».
  if (opts.inviteUrl) {
    lines.push(``, `🔑 <b>Персональный инвайт:</b>`, `<code>${escHtml(opts.inviteUrl)}</code>`);
  }

  // Inline-кнопки для B2B-заявок (WhatsApp Business / CRM-паттерн): founder
  // обрабатывает заявку прямо в Telegram, не переключаясь в почту/CRM.
  // ⚠️ Telegram inline_keyboard URL поддерживает ТОЛЬКО https://, http://, tg://
  //    (НЕ mailto: — Telegram парсит как http и видит «:tld» как порт → 400).
  //    Email рендерим в тексте сообщения (Telegram сам делает его кликабельным),
  //    а в кнопках держим только callback + https-ссылки.
  if (isB2B) {
    lines.push(``, `Ответить: ${escHtml(opts.email)} (клик по email → копирование/диалог в TG)`);
    const buttons: InlineButton[][] = [
      [{ text: "✅ Взял в работу", callback_data: `lead:taken:${opts.email}`.slice(0, 64) }],
    ];
    if (opts.unp) {
      buttons.push([{ text: "🔎 Проверить УНП на egr.gov.by", url: "https://egr.gov.by/" }]);
    }
    await sendTelegram(CHAT_ID, lines.join("\n"), buttons);
    return;
  }

  await sendTg(CHAT_ID, lines.join("\n"));
}

function escHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
