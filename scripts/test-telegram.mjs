#!/usr/bin/env node
/**
 * test-telegram.mjs — диагностика Telegram-интеграции прямо с сервера.
 *
 * Не требует ни авторизации, ни админ-роли — читает .env.production
 * и долбит Telegram API напрямую. Покажет конкретно что не так с
 * TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID.
 *
 * Запуск (на сервере):
 *   cd /var/www/ardesign && node scripts/test-telegram.mjs
 *
 * ИЛИ с явным указанием .env:
 *   ENV_FILE=/var/www/ardesign/.env.production node scripts/test-telegram.mjs
 */
import { readFileSync, existsSync } from "fs";
import { resolve } from "path";

const ENV_FILE = process.env.ENV_FILE || resolve(process.cwd(), ".env.production");

// ── 1. Парсим .env.production ───────────────────────────────────────────
function parseEnv(path) {
  if (!existsSync(path)) {
    console.error(`❌ Файл не найден: ${path}`);
    console.error(`   Запусти из /var/www/ardesign/ ИЛИ задай ENV_FILE=...`);
    process.exit(1);
  }
  const txt = readFileSync(path, "utf8");
  const out = {};
  for (const line of txt.split("\n")) {
    const m = /^\s*([A-Z_][A-Z0-9_]*)=(.*)$/.exec(line.trim());
    if (m) out[m[1]] = m[2].trim();
  }
  return out;
}

const env = parseEnv(ENV_FILE);
const BOT_TOKEN = env.TELEGRAM_BOT_TOKEN || process.env.TELEGRAM_BOT_TOKEN || "";
const CHAT_ID   = env.TELEGRAM_CHAT_ID   || process.env.TELEGRAM_CHAT_ID   || "";

console.log("\n📋 ARdesign · Telegram Diagnostic");
console.log("─".repeat(60));

// ── 2. Проверка формата ─────────────────────────────────────────────────
console.log(`\n🔍 Проверка переменных:`);
console.log(`   Файл:      ${ENV_FILE}`);

if (!BOT_TOKEN) {
  console.error(`   ❌ TELEGRAM_BOT_TOKEN — отсутствует`);
  console.error(`\n   Добавь в .env.production строку:`);
  console.error(`     TELEGRAM_BOT_TOKEN=8245953053:AAFxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx`);
  process.exit(1);
}

const tokenMask = BOT_TOKEN.length > 14
  ? `${BOT_TOKEN.slice(0, 12)}…${BOT_TOKEN.slice(-4)}`
  : "<too short>";
console.log(`   TOKEN:     ${tokenMask}   (длина ${BOT_TOKEN.length})`);

const tokenValid = /^\d+:[A-Za-z0-9_-]{30,}$/.test(BOT_TOKEN);
if (!tokenValid) {
  console.error(`\n   ❌ TOKEN не похож на правильный формат.`);
  console.error(`   Ожидается: <числа>:<30+ латинских символов/цифр/-/_>`);
  console.error(`   Пример:    8245953053:AAFZ1GG8w99EozSRMLnHfNqodFRrnSJtrWg`);
  console.error(`\n   Проверь: нет ли лишних скобок < >, пробелов, дублирования.`);
  console.error(`   Если был показан кому-то — отзови через @BotFather → API Token → Revoke.`);
  process.exit(1);
}

if (!CHAT_ID) {
  console.error(`\n   ❌ TELEGRAM_CHAT_ID — отсутствует`);
  console.error(`   Для канала: TELEGRAM_CHAT_ID=-1004234099163  (с минусом!)`);
  process.exit(1);
}
console.log(`   CHAT_ID:   ${CHAT_ID}`);

if (CHAT_ID.startsWith("-100")) {
  console.log(`              (формат канала ✓)`);
} else if (CHAT_ID.startsWith("-")) {
  console.log(`              (формат группы)`);
} else if (/^\d+$/.test(CHAT_ID)) {
  console.log(`              (положительное число — приватный чат с пользователем)`);
  console.log(`              Для канала ARdesign_by нужно с минусом, обычно -100...`);
}

// ── 3. getMe — проверяем токен ───────────────────────────────────────────
console.log(`\n🤖 Проверка бота (getMe)…`);
try {
  const r = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getMe`, {
    signal: AbortSignal.timeout(5000),
  });
  const body = await r.json();
  if (body.ok) {
    console.log(`   ✅ Бот живой: @${body.result.username} (${body.result.first_name})`);
  } else {
    console.error(`   ❌ Telegram API ответил: ${body.description || JSON.stringify(body)}`);
    if (r.status === 401) {
      console.error(`\n   Токен невалиден. Выйди в @BotFather → /mybots → выбери бота`);
      console.error(`   → API Token → скопируй заново и обнови в .env.production.`);
    }
    process.exit(1);
  }
} catch (e) {
  console.error(`   ❌ Сеть упала: ${e.message}`);
  process.exit(1);
}

// ── 4. sendMessage — пробуем отправить ──────────────────────────────────
console.log(`\n📨 Пробуем отправить тестовое сообщение в чат ${CHAT_ID}…`);
try {
  const r = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: CHAT_ID,
      text: `🎯 <b>ARdesign — диагностика прошла!</b>\n\nЕсли видишь это в канале/чате — Telegram-интеграция работает.\n\n⏰ ${new Date().toLocaleString("ru-RU", { timeZone: "Europe/Minsk" })}`,
      parse_mode: "HTML",
    }),
    signal: AbortSignal.timeout(5000),
  });
  const body = await r.json();
  if (body.ok) {
    console.log(`   ✅ Отправлено! Загляни в Telegram — должно быть сообщение.`);
    console.log(`\n${"─".repeat(60)}`);
    console.log(`🎉 Интеграция работает. После следующего деплоя B2B-заявки`);
    console.log(`   с сайта будут приходить сюда автоматически.`);
    process.exit(0);
  } else {
    console.error(`   ❌ Telegram API: ${body.description}`);
    if ((body.description || "").includes("chat not found")) {
      console.error(`\n   CHAT_ID '${CHAT_ID}' не найден ботом. Варианты:`);
      console.error(`     1. Бот не добавлен в канал @ARdesign_by — добавь как АДМИНА`);
      console.error(`        (Канал → Управление → Администраторы → +) с правом «Публикация».`);
      console.error(`     2. Wrong формат: для канала обычно -100xxxxxxxx (с минусом!).`);
      console.error(`     3. Чтобы получить точный chat_id канала: переслай боту @userinfobot`);
      console.error(`        любое сообщение из канала — он покажет ID.`);
    } else if ((body.description || "").toLowerCase().includes("forbidden")) {
      console.error(`\n   Бот не имеет права писать в канал. Дай ему права админа`);
      console.error(`   с разрешением «Публикация сообщений».`);
    }
    process.exit(1);
  }
} catch (e) {
  console.error(`   ❌ Сеть упала: ${e.message}`);
  process.exit(1);
}
