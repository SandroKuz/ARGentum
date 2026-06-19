#!/usr/bin/env tsx
/**
 * post-channel-catalog — постит в Telegram-канал @ardesign_by сообщение с
 * inline-кнопкой «Открыть каталог» → ardesign.by/catalog.
 *
 * Запуск НА СЕРВЕРЕ (где есть TELEGRAM_BOT_TOKEN):
 *   cd /var/www/ardesign && npx tsx scripts/post-channel-catalog.ts
 *
 * Бот должен быть админом канала с правом «Публикация сообщений».
 * Канал берётся из аргумента или TELEGRAM_CHANNEL (по умолчанию @ardesign_by).
 */
import { config } from "dotenv";
import { existsSync } from "fs";
// На сервере прод-переменные лежат в .env.production (не .env). Грузим
// сначала её, затем .env как fallback.
if (existsSync(".env.production")) config({ path: ".env.production" });
config(); // .env (если есть)

const channel = process.argv[2] || process.env.TELEGRAM_CHANNEL || "@ardesign_by";
const APP_URL = process.env.APP_URL || "https://ardesign.by";

async function main() {
  // sendTelegram читает BOT_TOKEN из process.env при импорте — импортируем
  // ПОСЛЕ загрузки dotenv, динамически.
  const { sendTelegram, botConfigured } = await import("../lib/telegram.js");

  if (!botConfigured()) {
    console.error("✗ TELEGRAM_BOT_TOKEN не задан (проверьте .env.production)");
    process.exit(1);
  }

  const text =
    "<b>ARdesign — примерь интерьер у себя дома</b>\n\n" +
    "Двери, мебель, свет и декор — посмотрите, как они встанут именно у вас, " +
    "ещё до покупки. Без приложений, прямо в браузере.\n\n" +
    "Нажмите кнопку ниже 👇";

  const ok = await sendTelegram(channel, text, [[
    { text: "🛋 Открыть каталог", url: `${APP_URL}/catalog` },
  ]]);

  if (ok) {
    console.log(`✓ Сообщение с кнопкой отправлено в ${channel}.`);
    console.log("  Закрепите его в канале вручную (⋮ → Закрепить), чтобы было всегда сверху.");
  } else {
    console.error(`✗ Не удалось отправить в ${channel}. Проверьте: бот — админ канала с правом «Публикация сообщений».`);
    process.exit(1);
  }
}

main();
