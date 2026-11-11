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

export function telegramRouter(deps: RouteDeps) {
  const { db } = deps;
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
      } else if (data.startsWith("extend:") && cb.message) {
        // «✅ Продлить на 30 дней» — нажимает только founder в Telegram.
        // Защита: чек telegram_id отправителя callback == TELEGRAM_CHAT_ID.
        const founderTgId = Number(process.env.TELEGRAM_CHAT_ID || 0);
        if (founderTgId && cb.from?.id !== founderTgId) {
          await answerCallback(cb.id, "Только founder может продлевать");
        } else {
          const sellerId = Number(data.split(":")[1]);
          if (sellerId) {
            const newEnd = new Date(Date.now() + 30 * 86400000).toISOString();
            db.prepare("UPDATE users SET plan = 'pro', plan_ends_at = ? WHERE id = ?").run(newEnd, sellerId);
            try { db.prepare("INSERT INTO audit_log (user_id, action, target) VALUES (?, ?, ?)").run(sellerId, "subscription_extended", `+30d by founder`); } catch { /* legacy */ }
            const seller = db.prepare("SELECT email FROM users WHERE id = ?").get(sellerId) as { email?: string } | undefined;
            const ends = new Date(newEnd).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" });
            const newText = `✅ <b>Подписка продлена</b> · ${esc(actor)}\n👤 ${esc(seller?.email ?? "?")}\n📅 До ${ends}`;
            await editMessageText(cb.message.chat.id, cb.message.message_id, newText);
            await answerCallback(cb.id, "Продлено на 30 дней");
          } else {
            await answerCallback(cb.id, "Не нашёл продавца");
          }
        }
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
    // /start login_<token> — bot-login deep-link (fallback к виджету).
    // Веб инициализировал token, открыл t.me/<bot>?start=login_TOKEN. Telegram
    // подставляет всё после /start как payload. Идентифицируем юзера по
    // telegram_id, создаём/находим user, выписываем sid, кладём в токен —
    // браузер запулит и поставит cookie.
    if (cmd.startsWith("/start login_")) {
      const token = msg.text.trim().split(/\s+/)[1]?.replace(/^login_/, "") ?? "";
      if (/^[0-9a-f]{32}$/.test(token)) {
        try {
          const row = db.prepare(
            "SELECT token, expires_at FROM telegram_login_tokens WHERE token = ?",
          ).get(token) as { token?: string; expires_at?: string } | undefined;
          if (!row || (row.expires_at && new Date(row.expires_at).getTime() < Date.now())) {
            await sendTelegram(senderChatId, "⏰ Ссылка для входа устарела. Вернитесь на сайт и нажмите «Войти через бота» ещё раз.");
            return res.sendStatus(200);
          }
          const tgId = msg.from?.id;
          if (!tgId) { await sendTelegram(senderChatId, "❌ Не удалось определить пользователя."); return res.sendStatus(200); }
          // Находим/создаём user по telegram_id
          // Founder (его telegram_id = TELEGRAM_CHAT_ID) ВСЕГДА админ —
          // вход через бота возвращает админ-доступ автоматически (фидбек
          // «раньше был админ через телеграм, сейчас не пускает»).
          const founderTgId = Number(process.env.TELEGRAM_CHAT_ID || 0);
          const founderEmail = (process.env.FOUNDER_EMAIL ?? "").toLowerCase();
          const isFounder = !!founderTgId && Number(tgId) === founderTgId;
          const found = db.prepare("SELECT id, role FROM users WHERE telegram_id = ?").get(tgId) as { id?: number; role?: string } | undefined;
          let userId: number;
          if (found?.id) {
            userId = found.id;
            if (isFounder && found.role !== "admin") {
              db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(userId);
            }
          } else if (isFounder && founderEmail) {
            // Founder привязывает свой telegram_id к СУЩЕСТВУЮЩЕМУ email-
            // аккаунту (вместо создания нового). Так asnizyk@gmail.com и
            // Telegram = один кабинет: история, товары, аналитика общие.
            const emailRow = db.prepare("SELECT id FROM users WHERE LOWER(email) = ?").get(founderEmail) as { id?: number } | undefined;
            if (emailRow?.id) {
              userId = emailRow.id;
              db.prepare(
                "UPDATE users SET telegram_id = ?, telegram_username = COALESCE(telegram_username, ?), role = 'admin' WHERE id = ?",
              ).run(tgId, msg.from?.username ?? null, userId);
            } else {
              const fakeEmail = `tg-${tgId}@telegram.local`;
              const ins = db.prepare(
                "INSERT INTO users (email, password_hash, role, telegram_id, telegram_username, auth_method) VALUES (?, '', 'admin', ?, ?, 'telegram')",
              ).run(fakeEmail, tgId, msg.from?.username ?? null);
              userId = Number(ins.lastInsertRowid);
            }
          } else {
            const fakeEmail = `tg-${tgId}@telegram.local`;
            const role = isFounder ? "admin" : "user";
            const ins = db.prepare(
              "INSERT INTO users (email, password_hash, role, telegram_id, telegram_username, auth_method) VALUES (?, '', ?, ?, ?, 'telegram')",
            ).run(fakeEmail, role, tgId, msg.from?.username ?? null);
            userId = Number(ins.lastInsertRowid);
          }
          // Founder — владелец кабинета (staff): ставим флаг is_owner.
          if (isFounder) db.prepare("UPDATE users SET is_owner = 1 WHERE id = ?").run(userId);
          // Выписываем sid: вставляем в sessions + кладём в токен (web запулит).
          const { randomBytes } = await import("crypto");
          const sid = randomBytes(16).toString("hex");
          db.prepare("INSERT INTO sessions (id, user_id) VALUES (?, ?)").run(sid, userId);
          db.prepare("UPDATE telegram_login_tokens SET sid_to_set = ?, user_id = ? WHERE token = ?").run(sid, userId, token);
          await sendTelegram(senderChatId, "✅ Вход подтверждён. Вернитесь на сайт ardesign.by — вы уже залогинены.");
        } catch (e) {
          console.error("[telegram] bot-login error:", (e as Error).message);
          await sendTelegram(senderChatId, "❌ Что-то пошло не так. Попробуйте ещё раз.");
        }
        return res.sendStatus(200);
      }
    }
    // /start link_<token> — продавец привязывает Telegram из кабинета, чтобы
    // заявки приходили сюда мгновенно. Токен одноразовый, 15 минут.
    if (cmd.startsWith("/start link_")) {
      const token = msg.text.trim().split(/\s+/)[1]?.replace(/^link_/, "") ?? "";
      const tgId = msg.from?.id;
      if (!/^[0-9a-f]{32}$/.test(token) || !tgId) {
        await sendTelegram(senderChatId, "Ссылка не распознана. Откройте кабинет на ardesign.by и нажмите «Подключить Telegram» ещё раз.");
        return res.sendStatus(200);
      }
      try {
        const row = db.prepare("SELECT user_id, expires_at FROM telegram_link_tokens WHERE token = ?")
          .get(token) as { user_id: number; expires_at: string } | undefined;
        if (!row || new Date(row.expires_at).getTime() < Date.now()) {
          await sendTelegram(senderChatId, "Ссылка устарела. Откройте кабинет на ardesign.by и нажмите «Подключить Telegram» ещё раз.");
          return res.sendStatus(200);
        }
        const other = db.prepare("SELECT id FROM users WHERE telegram_id = ? AND id != ?").get(tgId, row.user_id) as { id: number } | undefined;
        if (other) {
          await sendTelegram(senderChatId, "Этот Telegram уже привязан к другому аккаунту ARdesign. Напишите нам: admin@ardesign.by");
          return res.sendStatus(200);
        }
        db.transaction(() => {
          db.prepare("UPDATE users SET telegram_id = ?, telegram_username = ? WHERE id = ?").run(tgId, msg.from?.username ?? null, row.user_id);
          db.prepare("DELETE FROM telegram_link_tokens WHERE token = ?").run(token);
        })();
        await sendTelegram(senderChatId, "Готово. Новые заявки покупателей будут приходить сюда сразу, как только их отправят. Чем быстрее ответ — тем больше сделок.");
      } catch (e) {
        console.error("[telegram] link error:", (e as Error).message);
        await sendTelegram(senderChatId, "Не получилось привязать. Попробуйте ещё раз из кабинета.");
      }
      return res.sendStatus(200);
    }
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
