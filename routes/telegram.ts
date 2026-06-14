/**
 * Telegram Bot webhook — входящие сообщения боту.
 *
 * Зачем: магазин/покупатель пишет напрямую боту @Design_AR_bot (кнопка
 * «Написать боту» на /business). Раньше эти сообщения уходили в пустоту —
 * у бота не было обработчика. Теперь Telegram POST'ит каждый апдейт сюда,
 * и мы:
 *   1. /start → приветствие + объяснение что это за бот.
 *   2. Любой текст → пересылаем founder'у (TELEGRAM_CHAT_ID) + автоответ
 *      отправителю «принято, скоро ответим».
 *
 * Безопасность: Telegram не подписывает webhook'и HMAC'ом. Защита —
 * secret_token в заголовке X-Telegram-Bot-Api-Secret-Token (мы задаём его
 * при setWebhook и сверяем здесь). Без совпадения — 401, чтобы посторонний
 * не мог инжектить фейковые апдейты.
 *
 * Настройка (один раз, после деплоя):
 *   curl "https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://ardesign.by/api/telegram/webhook&secret_token=<SECRET>"
 *   где <SECRET> = значение TELEGRAM_WEBHOOK_SECRET в .env.production.
 *   Подробности: docs/TELEGRAM-SETUP.md
 */
import { Router } from "express";
import type { RouteDeps } from "./_types.js";
import { sendTelegram, founderChatId, answerCallback, editMessageText } from "../lib/telegram.js";

const WEBHOOK_SECRET = process.env.TELEGRAM_WEBHOOK_SECRET ?? "";
const BOT_TOKEN      = process.env.TELEGRAM_BOT_TOKEN ?? "";

interface TgUser { id: number; first_name?: string; last_name?: string; username?: string }
interface TgUpdate {
  message?: {
    message_id: number;
    from?: TgUser;
    chat: { id: number; type: string };
    text?: string;
  };
  callback_query?: {
    id: string;
    from?: TgUser;
    data?: string;
    message?: { message_id: number; chat: { id: number }; text?: string };
  };
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function telegramRouter(_deps: RouteDeps) {
  const router = Router();

  // POST /api/telegram/webhook — Telegram шлёт сюда каждый апдейт бота.
  router.post("/webhook", async (req, res) => {
    // Verify secret — отсекаем посторонние POST'ы. Если секрет не задан в env,
    // webhook отключён (возвращаем 200, чтобы Telegram не ретраил бесконечно).
    if (!WEBHOOK_SECRET) return res.sendStatus(200);
    const got = req.get("X-Telegram-Bot-Api-Secret-Token");
    if (got !== WEBHOOK_SECRET) return res.sendStatus(401);

    const update = req.body as TgUpdate;

    // ── Нажатие inline-кнопки (callback_query) — напр. «✅ Взял в работу» ──
    const cb = update?.callback_query;
    if (cb) {
      const data = cb.data ?? "";
      const actor = cb.from?.username ? `@${cb.from.username}`
                  : [cb.from?.first_name, cb.from?.last_name].filter(Boolean).join(" ").trim() || "founder";
      if (data.startsWith("lead:taken:") && cb.message) {
        const time = new Date().toLocaleString("ru-RU", { timeZone: "Europe/Minsk", hour: "2-digit", minute: "2-digit" });
        // Переписываем шапку сообщения, кнопки убираем (editMessageText без reply_markup).
        const newText = `✅ <b>Взято в работу</b> · ${esc(actor)} · ${time}\n\n` +
          esc(cb.message.text ?? "").replace(/^.*?\n/, ""); // отрезаем старую шапку-строку
        await editMessageText(cb.message.chat.id, cb.message.message_id, newText);
        await answerCallback(cb.id, "Отмечено: в работе");
      } else if (data === "menu:ask" && cb.message) {
        // Пользователь нажал «💬 Написать вопрос» в стартовом меню.
        // Подсказываем как написать + убираем кнопки чтобы не клик-спамил.
        await sendTelegram(cb.message.chat.id,
          "✍️ Просто напишите сюда ваш вопрос обычным сообщением.\n\n" +
          "Я перешлю его команде, и вам ответят в течение рабочего дня.",
        );
        await answerCallback(cb.id);
      } else {
        await answerCallback(cb.id);
      }
      return res.sendStatus(200);
    }

    const msg = update?.message;
    if (!msg || !msg.text) return res.sendStatus(200);

    const fromName = [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(" ").trim()
      || msg.from?.username || "пользователь";
    const handle = msg.from?.username ? `@${msg.from.username}` : `id ${msg.from?.id ?? "?"}`;
    const senderChatId = msg.chat.id;

    // /start — приветствие + меню с кнопками (как Wallet/Shopify-боты у гигантов).
    // Покупатель сразу видит «куда идти», без необходимости печатать.
    // URL-кнопки = глубокие ссылки → SPA откроется на нужной странице.
    const cmd = msg.text.trim().toLowerCase();
    if (cmd.startsWith("/start")) {
      await sendTelegram(senderChatId,
        `👋 Привет, <b>${esc(msg.from?.first_name ?? "друг")}</b>!\n\n` +
        "Это бот <b>ARdesign</b> — <i>«Сначала примерь. Потом купи.»</i>\n\n" +
        "Что вас интересует?",
        [
          [{ text: "🛋 Открыть каталог",       url: "https://ardesign.by/" }],
          [{ text: "📸 Сфотать свою вещь",     url: "https://ardesign.by/try" }],
          [{ text: "🏪 Я магазин, хочу подключиться", url: "https://ardesign.by/business" }],
          [{ text: "💬 Написать вопрос",       callback_data: "menu:ask" }],
        ],
      );
      return res.sendStatus(200);
    }
    // Команды из persistent-меню (кнопка Menu / автодополнение по «/»).
    if (cmd.startsWith("/catalog")) {
      await sendTelegram(senderChatId, "🛋 Каталог ARdesign — примерьте любой предмет дома:", [[{ text: "Открыть каталог", url: "https://ardesign.by/" }]]);
      return res.sendStatus(200);
    }
    if (cmd.startsWith("/try")) {
      await sendTelegram(senderChatId, "📸 Сфотайте свою вещь — и примерьте её в комнате:", [[{ text: "Примерить свою вещь", url: "https://ardesign.by/try" }]]);
      return res.sendStatus(200);
    }
    if (cmd.startsWith("/shop")) {
      await sendTelegram(senderChatId, "🏪 Подключите магазин к ARdesign — покупатели примеряют ваши товары в AR:", [[{ text: "Подключить магазин", url: "https://ardesign.by/business" }]]);
      return res.sendStatus(200);
    }

    // Любой другой текст — пересылаем founder'у + подтверждаем отправителю.
    const founder = founderChatId();
    if (founder) {
      await sendTelegram(founder,
        `📩 <b>Сообщение боту</b>\n` +
        `👤 ${esc(fromName)} (${esc(handle)})\n` +
        `💬 ${esc(msg.text)}\n\n` +
        `Ответить: открой диалог с ${esc(handle)} в Telegram.`,
      );
    }
    // Автоответ отправителю — «принято».
    await sendTelegram(senderChatId,
      "✅ Спасибо! Ваше сообщение получено. Мы свяжемся с вами в течение рабочего дня.\n\n" +
      "А пока — примерьте любой предмет у себя дома: ardesign.by",
    );

    res.sendStatus(200);
  });

  // GET /api/telegram/diag — диагностика без раскрытия секретов. Дёргает
  // getWebhookInfo у Telegram'а от имени нашего бота и возвращает состояние
  // + наши env-флаги (длины секретов, не значения). Можно открыть в браузере.
  router.get("/diag", async (_req, res) => {
    const out: Record<string, unknown> = {
      env: {
        bot_token_set:    !!BOT_TOKEN,
        bot_token_length: BOT_TOKEN.length || 0,
        webhook_secret_set:    !!WEBHOOK_SECRET,
        webhook_secret_length: WEBHOOK_SECRET.length || 0,
        founder_chat_id_set:   !!founderChatId(),
        app_url:               process.env.APP_URL ?? "(not set)",
      },
    };
    if (!BOT_TOKEN) { res.json(out); return; }
    try {
      const r = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getWebhookInfo`, {
        signal: AbortSignal.timeout(8000),
      });
      const json = await r.json() as { ok: boolean; result?: Record<string, unknown>; description?: string };
      out.telegram = json.ok ? json.result : { error: json.description };
    } catch (e) {
      out.telegram = { error: (e as Error).message };
    }
    res.json(out);
  });

  return router;
}
