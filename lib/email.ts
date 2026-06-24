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

/**
 * Passwordless login — 6-digit code to the buyer's email.
 * Big numeric block in the body so iOS auto-suggests it from the lock screen.
 */
export async function sendMagicCode(to: string, code: string): Promise<void> {
  // Лог в журнал — ВСЕГДА (даже при настроенном SMTP). Причина: если письмо
  // не доходит (Gmail SMTP_PASS обычным паролем не работает — нужен App
  // Password; провайдеры режут письма с нового домена и т.п.), владелец
  // обязан иметь резервный способ войти. journalctl -u ardesign | grep
  // MAGIC_CODE покажет код за секунды. Отключить можно env'ом
  // SUPPRESS_MAGIC_LOG=1 когда уверены, что SMTP работает стабильно.
  if (process.env.SUPPRESS_MAGIC_LOG !== "1") {
    console.warn(`[auth] MAGIC_CODE для ${to} = ${code}`);
  }
  if (!process.env.SMTP_HOST) return;
  try {
    await send({
      to,
      subject: `Ваш код входа: ${code} — ARdesign`,
      html: `
      <div style="font-family:-apple-system,sans-serif;max-width:520px;margin:0 auto;padding:32px;background:#fff">
        <h1 style="color:#1a1a2e;font-size:22px;margin:0 0 6px">Вход в ARdesign</h1>
        <p style="color:#666;margin:0 0 28px">Введите этот код в окне входа. Он действителен 10 минут.</p>
        <div style="font-family:'SF Mono',Menlo,monospace;font-size:38px;letter-spacing:.32em;font-weight:700;color:#ff6f61;padding:18px 22px;background:#fff5f3;border-radius:14px;text-align:center">
          ${code}
        </div>
        <p style="color:#999;font-size:12px;margin-top:28px">
          Если вы не запрашивали этот код — просто проигнорируйте письмо. Никто не сможет войти без него.
        </p>
        <hr style="border:none;border-top:1px solid #eee;margin:22px 0">
        <p style="color:#999;font-size:11px;margin:0">ardesign.by — AR-примерка интерьера</p>
      </div>`,
    });
  } catch (e) {
    // Громкий лог ошибки SMTP — обычно «Invalid login» (нужен App Password
    // вместо обычного пароля Gmail) или «Connection timeout» (порт/host
    // неправильный). MAGIC_CODE уже в журнале выше — войти можно, проблема
    // только в доставке писем.
    console.error(`[auth] SMTP send failed for ${to}: ${(e as Error).message} — см. MAGIC_CODE выше`);
  }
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
          Если у вас есть вопросы, напишите нам: admin@ardesign.by
        </p>
      </div>`,
  });
}

/** Weekly digest продавцу — retention-механика. Прогресс за неделю + воронка
 *  + совет по конверсии (та же anti-churn логика, что виджет на дашборде). */
export async function sendSellerDigest(to: string, d: {
  sellerName: string;
  views: number;
  viewsDelta: number;
  inquiries: number;
  products: number;
  tip: string;
}): Promise<void> {
  const arrow = d.viewsDelta >= 0 ? "↗" : "↘";
  const deltaColor = d.viewsDelta >= 0 ? "#16a34a" : "#dc2626";
  await send({
    to,
    subject: `ARdesign · ваша неделя: ${d.views} просмотров, ${d.inquiries} заявок`,
    html: `
      <div style="font-family:-apple-system,sans-serif;max-width:540px;margin:0 auto;padding:32px;background:#fff">
        <p style="font-size:12px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#ff6f61;margin:0 0 8px">Отчёт за неделю</p>
        <h2 style="color:#1d1d1f;font-size:24px;margin:0 0 6px">Привет, ${escapeHtmlDigest(d.sellerName)}!</h2>
        <p style="color:#6e6e73;margin:0 0 24px">Вот что произошло в вашем кабинете ARdesign за 7 дней.</p>
        <table style="width:100%;border-collapse:separate;border-spacing:8px 0;margin-bottom:24px">
          <tr>
            <td style="background:#f5f7fa;border-radius:14px;padding:18px;text-align:center;width:33%">
              <div style="font-size:30px;font-weight:800;color:#1d1d1f">${d.views}</div>
              <div style="font-size:12px;color:#8e8e93;margin-top:4px">просмотров</div>
              <div style="font-size:12px;color:${deltaColor};font-weight:600;margin-top:2px">${arrow} ${d.viewsDelta >= 0 ? "+" : ""}${d.viewsDelta}%</div>
            </td>
            <td style="background:#f5f7fa;border-radius:14px;padding:18px;text-align:center;width:33%">
              <div style="font-size:30px;font-weight:800;color:#ff6f61">${d.inquiries}</div>
              <div style="font-size:12px;color:#8e8e93;margin-top:4px">заявок</div>
            </td>
            <td style="background:#f5f7fa;border-radius:14px;padding:18px;text-align:center;width:33%">
              <div style="font-size:30px;font-weight:800;color:#1d1d1f">${d.products}</div>
              <div style="font-size:12px;color:#8e8e93;margin-top:4px">товаров</div>
            </td>
          </tr>
        </table>
        <div style="background:#fff7f5;border:1px solid rgba(255,111,97,.2);border-radius:14px;padding:16px;margin-bottom:24px">
          <p style="font-weight:700;color:#1d1d1f;margin:0 0 6px;font-size:14px">Совет недели</p>
          <p style="color:#515154;margin:0;font-size:13.5px;line-height:1.5">${escapeHtmlDigest(d.tip)}</p>
        </div>
        <a href="${APP_URL}/dashboard" style="display:inline-block;background:linear-gradient(135deg,#ff6f61,#e8432f);color:#fff;padding:13px 26px;border-radius:12px;text-decoration:none;font-weight:700">Открыть кабинет</a>
        <p style="color:#aeaeb2;font-size:12px;margin-top:24px">Вопросы — admin@ardesign.by</p>
      </div>`,
  });
}

function escapeHtmlDigest(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
