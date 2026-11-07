import { Router } from "express";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import type { RouteDeps, AuthRequest, UserRow } from "./_types.js";
import { validate, schemas } from "../lib/validate.js";
import { audit, clientIp } from "../lib/audit.js";
import { isOwner, getPermissions } from "../lib/staff.js";
import { sendWelcome, sendMagicCode } from "../lib/email.js";
import { sendSms, normalisePhone, isAllowedPhone } from "../lib/sms.js";
import { notifyNewSeller } from "../lib/telegram.js";
import { verifyTelegramPayload, type TgPayload } from "../lib/telegram-oauth.js";

// Sentinel password hash for passwordless accounts (Telegram, email magic).
// bcrypt of a 64-char random secret that's never persisted anywhere → password
// login for these users is unconditionally rejected by the timing-safe compare.
const PASSWORDLESS_HASH = "$2a$12$0000000000000000000000.PASSWORDLESS.AUTH.SENTINEL.";

const MAGIC_CODE_TTL_MS  = 10 * 60 * 1000;  // 10 minutes
const MAGIC_MAX_ATTEMPTS = 5;               // per-token verify attempts
const MAGIC_COOLDOWN_MS  = 30 * 1000;       // re-request the same email

function hashCode(code: string, identifier: string): string {
  const salt = process.env.JWT_SECRET ?? "dev-secret";
  return crypto.createHash("sha256").update(`${code}|${identifier}|${salt}`).digest("hex");
}

// Match the flags used when the cookie is set (server.ts cookieOpts) so
// browsers reliably remove it instead of orphaning a SameSite/secure cookie.
// Honors the same COOKIE_SECURE override (test/CI runs prod-mode over HTTP).
const CLEAR_SECURE = process.env.COOKIE_SECURE === "0" ? false :
                     process.env.COOKIE_SECURE === "1" ? true  : process.env.NODE_ENV === "production";
const CLEAR_SID_OPTS = { httpOnly: true, sameSite: "lax" as const, secure: CLEAR_SECURE };

export function authRouter({ db, stmts, rotateSession, createAuthToken, authenticate }: RouteDeps) {
  const router = Router();

  router.post("/register", validate(schemas.register), async (req: AuthRequest, res) => {
    const { email, password, invite_code, ref } = req.body as { email: string; password: string; invite_code?: string; ref?: string };
    const ip = clientIp(req as Parameters<typeof clientIp>[0]);
    const hash = await bcrypt.hash(password, 12);

    // Validate invite code if provided (case-insensitive)
    let inviteRow: { id: number; trial_days: number; used_count: number; max_uses: number; expires_at: string | null } | undefined;
    if (invite_code) {
      inviteRow = db.prepare(`
        SELECT id, trial_days, used_count, max_uses, expires_at
        FROM seller_invites
        WHERE code = ? AND (expires_at IS NULL OR expires_at > datetime('now'))
        AND used_count < max_uses
      `).get(invite_code.toUpperCase().trim()) as typeof inviteRow;
      if (!inviteRow) {
        return res.status(400).json({ error: "Код недействителен или устарел" });
      }
    }

    // Buyer-to-buyer referral: `ref` is the inviter's user id encoded base36.
    // Resolved to a real id; reward grant happens later (on first AR view of
    // the new user) — see routes/ar.ts. Self-referral guarded.
    let referredBy: number | null = null;
    if (typeof ref === "string" && /^[0-9a-z]{1,8}$/.test(ref)) {
      const candidate = parseInt(ref, 36);
      if (Number.isInteger(candidate) && candidate > 0) {
        const exists = db.prepare("SELECT 1 FROM users WHERE id = ?").get(candidate);
        if (exists) referredBy = candidate;
      }
    }

    try {
      const trialEndsAt = inviteRow
        ? new Date(Date.now() + inviteRow.trial_days * 86_400_000).toISOString()
        : null;
      const role = inviteRow ? "seller" : "user";
      const result = stmts.createUser.run(email, hash, role, new Date().toISOString(), ip, "1.0");
      const userId = result.lastInsertRowid as number;

      if (inviteRow) {
        db.prepare("UPDATE users SET plan = 'pro', plan_ends_at = ? WHERE id = ?").run(trialEndsAt, userId);
        db.prepare("UPDATE seller_invites SET used_count = used_count + 1 WHERE id = ?").run(inviteRow.id);
        audit(db, { userId, action: "seller_trial_start", target: `${invite_code}:${inviteRow.trial_days}d`, ip });
        notifyNewSeller(email).catch(() => {});
      }
      if (referredBy && referredBy !== userId) {
        db.prepare("UPDATE users SET referred_by = ? WHERE id = ?").run(referredBy, userId);
        audit(db, { userId, action: "referral_signup", target: String(referredBy), ip });
      }

      rotateSession(req, res, userId);
      const token = createAuthToken(userId);
      const user = stmts.getUserById.get(userId);
      audit(db, { userId, action: "register", ip, requestId: req.requestId });
      sendWelcome(email).catch(() => {});
      res.json({ token, user, trial_activated: !!inviteRow, trial_days: inviteRow?.trial_days });
    } catch {
      res.status(409).json({ error: "Этот email уже зарегистрирован — войдите" });
    }
  });

  // GET /api/auth/my-ref-link — returns { code, share_url } so authed buyer
  // can copy/share. Tiny endpoint: no rate limit, no DB write — just encode
  // the user id base36 and slot it into APP_URL.
  router.get("/my-ref-link", authenticate, (req: AuthRequest, res) => {
    const userId = req.user!.id;
    const code = userId.toString(36);
    const APP_URL = process.env.APP_URL || "https://ardesign.by";
    res.json({ code, share_url: `${APP_URL}/register?ref=${code}` });
  });

  // ────────────────────────────────────────────────────────────────────────
  // GET /api/auth/smtp-test — диагностика SMTP без сессии.
  // Защита: ?token=$JWT_SECRET (первые 16 hex). У владельца JWT_SECRET в
  // .env.production уже есть, лишних секретов плодить не нужно. Шлёт
  // тестовое письмо на ?to= и возвращает либо ok=true, либо точную ошибку
  // (типа «Invalid login: 535-5.7.8 Username and Password not accepted» —
  // верный сигнал что Gmail требует App Password, не обычный пароль).
  // ────────────────────────────────────────────────────────────────────────
  router.get("/smtp-test", async (req, res) => {
    const expected = (process.env.JWT_SECRET ?? "").slice(0, 16);
    if (!expected || req.query.token !== expected) {
      return res.status(403).json({ error: "Forbidden — нужен ?token=<первые 16 hex JWT_SECRET>" });
    }
    const to = String(req.query.to ?? "");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return res.status(400).json({ error: "?to=<email>" });
    const config = {
      SMTP_HOST: process.env.SMTP_HOST ?? null,
      SMTP_PORT: process.env.SMTP_PORT ?? "587 (default)",
      SMTP_USER: process.env.SMTP_USER ?? null,
      SMTP_PASS_set: !!process.env.SMTP_PASS,
      SMTP_FROM: process.env.SMTP_FROM ?? "default",
    };
    if (!process.env.SMTP_HOST) return res.json({ ok: false, config, error: "SMTP_HOST не задан" });
    try {
      const nodemailer = await import("nodemailer");
      const transport = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT) || 587,
        secure: Number(process.env.SMTP_PORT) === 465,
        auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
        // Короткие таймауты: если VPS блокирует исходящий 587 (частая защита
        // от спама у хостеров), без них запрос висит до nginx 504. С ними —
        // быстрый ETIMEDOUT с понятной подсказкой.
        connectionTimeout: 8000,
        greetingTimeout: 8000,
        socketTimeout: 8000,
      });
      await transport.verify();
      const info = await transport.sendMail({
        from: process.env.SMTP_FROM ?? "ARdesign <noreply@ardesign.by>",
        to, subject: "ARdesign SMTP test",
        text: "Если вы это читаете — SMTP работает. Удалите письмо.",
      });
      res.json({ ok: true, config, messageId: info.messageId, accepted: info.accepted });
    } catch (e) {
      const msg = (e as Error).message;
      res.json({ ok: false, config, error: msg,
        hint: /invalid login|authentication|535|534/i.test(msg)
          ? "Gmail/Yandex требуют APP PASSWORD, не обычный пароль. Включите 2FA → сгенерируйте App Password."
          : /timeout|etimedout|econnrefused|enotfound/i.test(msg)
          ? "СОЕДИНЕНИЕ НЕ УСТАНОВЛЕНО. Скорее всего хостинг (cloudvps.by) блокирует исходящий порт 587/465 — частая защита от спама. Решения: (1) попросить хостинг открыть SMTP-порты, ИЛИ (2) перейти на HTTP email-API (Brevo/Resend) — порт 443 не блокируется. Пока работает аварийный MAGIC_CODE в журнале."
          : "Проверьте SMTP_HOST/PORT/USER/PASS.",
      });
    }
  });

  // ────────────────────────────────────────────────────────────────────────
  // Telegram bot-login (deep-link fallback, без widget'а и /setdomain).
  // POST /api/auth/telegram-bot/start  → { url: t.me/<bot>?start=login_TOKEN }
  // GET  /api/auth/telegram-bot/poll?token=X
  //   200 { ok: true } + cookie sid  (если webhook успел проставить sid_to_set)
  //   200 { ok: false } (ждать дальше)
  //   410 (expired)
  // Сам обработчик /start login_X — в routes/telegram.ts.
  // ────────────────────────────────────────────────────────────────────────
  router.post("/telegram-bot/start", (req: AuthRequest, res) => {
    const VITE_BOT = process.env.VITE_TG_BOT_USERNAME;
    if (!VITE_BOT) return res.status(503).json({ error: "Telegram bot не настроен" });
    const token = crypto.randomBytes(16).toString("hex");
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    db.prepare(
      "INSERT INTO telegram_login_tokens (token, expires_at) VALUES (?, ?)",
    ).run(token, expiresAt);
    audit(db, { action: "tg_botlogin_start", target: token.slice(0, 8), ip: clientIp(req as Parameters<typeof clientIp>[0]), requestId: req.requestId });
    res.json({ url: `https://t.me/${VITE_BOT}?start=login_${token}` });
  });

  router.get("/telegram-bot/poll", (req: AuthRequest, res) => {
    const token = String(req.query.token ?? "");
    if (!/^[0-9a-f]{32}$/.test(token)) return res.status(400).json({ error: "bad token" });
    const row = db.prepare(
      "SELECT sid_to_set, user_id, expires_at FROM telegram_login_tokens WHERE token = ?",
    ).get(token) as { sid_to_set: string | null; user_id: number | null; expires_at: string } | undefined;
    if (!row) return res.status(404).json({ error: "not found" });
    if (new Date(row.expires_at).getTime() < Date.now()) {
      db.prepare("DELETE FROM telegram_login_tokens WHERE token = ?").run(token);
      return res.status(410).json({ error: "expired" });
    }
    if (!row.sid_to_set || !row.user_id) return res.json({ ok: false });
    // Готов — ставим cookie и удаляем токен (одноразовый). Имя cookie и
    // опции дублируем здесь намеренно — это уже устоявшийся контракт
    // (server.ts SESSION_COOKIE = "sid", cookieOpts: httpOnly+lax+secure).
    const isProd = process.env.NODE_ENV === "production";
    const cookieSecure = process.env.COOKIE_SECURE === "0" ? false
      : process.env.COOKIE_SECURE === "1" ? true : isProd;
    res.cookie("sid", row.sid_to_set, {
      httpOnly: true, sameSite: "lax", secure: cookieSecure,
      maxAge: 90 * 24 * 60 * 60 * 1000,
    });
    db.prepare("DELETE FROM telegram_login_tokens WHERE token = ?").run(token);
    const user = stmts.getUserById.get(row.user_id);
    audit(db, { userId: row.user_id, action: "tg_botlogin_complete", ip: clientIp(req as Parameters<typeof clientIp>[0]), requestId: req.requestId });
    res.json({ ok: true, user });
  });

  router.post("/login", validate(schemas.login), async (req: AuthRequest, res) => {
    const { email, password } = req.body as { email: string; password: string };
    const ip = clientIp(req as Parameters<typeof clientIp>[0]);

    // ── Anomaly detection: IP-based failed login counter ────────────────────
    // Counts audit_log entries for this IP in last 15 min.
    // Blocks at 5+ failures — more targeted than the global rate limiter.
    const recentFails = (db.prepare(`
      SELECT COUNT(*) as c FROM audit_log
      WHERE action = 'login_fail' AND ip = ?
        AND created_at >= datetime('now', '-15 minutes')
    `).get(ip) as { c: number }).c;

    if (recentFails >= 5) {
      audit(db, { action: "ip_blocked", target: ip, ip, requestId: req.requestId });
      return res.status(429).json({ error: "Слишком много неудачных попыток. Попробуйте через 15 минут или войдите кодом." });
    }

    const user = stmts.getUserByEmail.get(email) as UserRow | undefined;
    const fakeHash = "$2a$12$invalidhashfortimingnormalization.000000000000000000000";
    const passwordMatch = await bcrypt.compare(password, user?.password_hash ?? fakeHash);

    if (!user || !passwordMatch) {
      audit(db, { userId: user?.id, action: "login_fail", target: email, ip, requestId: req.requestId });
      return res.status(401).json({ error: "Неверная почта или пароль" });
    }

    rotateSession(req, res, user.id);
    const token = createAuthToken(user.id);
    const safeUser = stmts.getUserById.get(user.id);
    audit(db, { userId: user.id, action: "login", ip, requestId: req.requestId });
    res.json({ token, user: safeUser });
  });

  // ────────────────────────────────────────────────────────────────────────
  // Passwordless: Email magic-code (step 1 — request)
  // POST /api/auth/passwordless/email/start { email, consent?, ref? }
  // Always returns 200 (timing-uniform) so attackers can't enumerate emails.
  // Cooldown 30s per identifier prevents spam through the same SMTP relay.
  // ────────────────────────────────────────────────────────────────────────
  router.post("/passwordless/email/start", validate(schemas.magicStart), async (req: AuthRequest, res) => {
    const { email, ref } = req.body as { email: string; consent?: true; ref?: string };
    const ip = clientIp(req as Parameters<typeof clientIp>[0]);

    const cooldownCutoff = new Date(Date.now() - MAGIC_COOLDOWN_MS).toISOString();
    const recent = db.prepare(`
      SELECT 1 FROM auth_tokens
      WHERE kind = 'email' AND identifier = ? AND created_at >= ?
    `).get(email, cooldownCutoff);
    if (recent) {
      return res.json({ ok: true, cooldown: true });
    }

    const code = String(Math.floor(100000 + Math.random() * 900000));
    const expiresAt = new Date(Date.now() + MAGIC_CODE_TTL_MS).toISOString();
    db.prepare(`
      INSERT INTO auth_tokens (kind, identifier, code_hash, expires_at, created_ip)
      VALUES ('email', ?, ?, ?, ?)
    `).run(email, hashCode(code, email), expiresAt, ip);

    audit(db, { action: "magic_email_start", target: email, ip, requestId: req.requestId });
    // Cache the ref on the unused token row so /verify can read it on create.
    if (ref) db.prepare("UPDATE auth_tokens SET created_ip = ? WHERE id = last_insert_rowid()").run(`${ip}|ref=${ref}`);

    // Fire-and-forget: don't block response on SMTP latency.
    sendMagicCode(email, code).catch(() => {});
    res.json({ ok: true });
  });

  // ────────────────────────────────────────────────────────────────────────
  // Passwordless: Email magic-code (step 2 — verify)
  // POST /api/auth/passwordless/email/verify { email, code }
  // Creates the user on first verification, then signs them in.
  // ────────────────────────────────────────────────────────────────────────
  router.post("/passwordless/email/verify", validate(schemas.magicVerify), (req: AuthRequest, res) => {
    const { email, code } = req.body as { email: string; code: string };
    const ip = clientIp(req as Parameters<typeof clientIp>[0]);

    const tokenRow = db.prepare(`
      SELECT id, code_hash, attempts, expires_at, consumed_at, created_ip
      FROM auth_tokens
      WHERE kind = 'email' AND identifier = ?
      ORDER BY id DESC LIMIT 1
    `).get(email) as {
      id: number; code_hash: string; attempts: number;
      expires_at: string; consumed_at: string | null; created_ip: string;
    } | undefined;

    if (!tokenRow || tokenRow.consumed_at) {
      audit(db, { action: "magic_email_fail", target: `${email}:no-token`, ip });
      return res.status(400).json({ error: "Код не запрашивали или уже использован" });
    }
    if (new Date(tokenRow.expires_at).getTime() < Date.now()) {
      audit(db, { action: "magic_email_fail", target: `${email}:expired`, ip });
      return res.status(400).json({ error: "Код истёк, запросите новый" });
    }
    if (tokenRow.attempts >= MAGIC_MAX_ATTEMPTS) {
      audit(db, { action: "magic_email_fail", target: `${email}:throttle`, ip });
      return res.status(429).json({ error: "Слишком много попыток. Запросите новый код." });
    }

    const expected = hashCode(code, email);
    db.prepare("UPDATE auth_tokens SET attempts = attempts + 1 WHERE id = ?").run(tokenRow.id);
    if (!crypto.timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(tokenRow.code_hash, "hex"))) {
      audit(db, { action: "magic_email_fail", target: `${email}:bad-code`, ip });
      return res.status(401).json({ error: "Неверный код" });
    }

    db.prepare("UPDATE auth_tokens SET consumed_at = CURRENT_TIMESTAMP WHERE id = ?").run(tokenRow.id);

    let user = stmts.getUserByEmail.get(email) as UserRow | undefined;
    if (!user) {
      // Extract ref hint from created_ip column (encoded "ip|ref=XXX")
      let referredBy: number | null = null;
      const refMatch = /ref=([0-9a-z]+)/i.exec(tokenRow.created_ip || "");
      if (refMatch) {
        const candidate = parseInt(refMatch[1], 36);
        if (Number.isInteger(candidate) && candidate > 0) {
          const exists = db.prepare("SELECT 1 FROM users WHERE id = ?").get(candidate);
          if (exists) referredBy = candidate;
        }
      }
      const result = stmts.createUser.run(email, PASSWORDLESS_HASH, "user", new Date().toISOString(), ip, "1.0");
      const userId = result.lastInsertRowid as number;
      db.prepare("UPDATE users SET auth_method = 'email', email_verified = 1 WHERE id = ?").run(userId);
      if (referredBy && referredBy !== userId) {
        db.prepare("UPDATE users SET referred_by = ? WHERE id = ?").run(referredBy, userId);
      }
      audit(db, { userId, action: "magic_email_register", ip, requestId: req.requestId });
      sendWelcome(email).catch(() => {});
      user = stmts.getUserByEmail.get(email) as UserRow;
    } else {
      db.prepare("UPDATE users SET email_verified = 1 WHERE id = ? AND email_verified = 0").run(user.id);
    }

    rotateSession(req, res, user.id);
    const token = createAuthToken(user.id);
    const safeUser = stmts.getUserById.get(user.id);
    audit(db, { userId: user.id, action: "magic_email_login", ip, requestId: req.requestId });
    res.json({ token, user: safeUser });
  });

  // ────────────────────────────────────────────────────────────────────────
  // Telegram Login Widget callback
  // POST /api/auth/telegram { id, first_name, ..., auth_date, hash, ref? }
  // HMAC validated by lib/telegram-oauth.ts. Telegram id → users.telegram_id.
  // Email is unique-required in our schema → synthesise a stable placeholder
  // "tg-<id>@telegram.local" (the buyer can attach a real email later).
  // ────────────────────────────────────────────────────────────────────────
  router.post("/telegram", validate(schemas.telegramLogin), (req: AuthRequest, res) => {
    const ip = clientIp(req as Parameters<typeof clientIp>[0]);
    const botToken = process.env.TELEGRAM_BOT_TOKEN ?? "";
    if (!botToken) return res.status(503).json({ error: "Вход через Telegram пока недоступен — войдите по почте" });

    const { ref, ...payload } = req.body as TgPayload & { ref?: string };
    const v = verifyTelegramPayload(payload, botToken);
    if (!v.ok) {
      audit(db, { action: "telegram_login_fail", target: v.reason, ip, requestId: req.requestId });
      return res.status(401).json({ error: "Подпись Telegram не прошла проверку" });
    }

    let user = db.prepare("SELECT * FROM users WHERE telegram_id = ?").get(payload.id) as UserRow | undefined;
    if (!user) {
      let referredBy: number | null = null;
      if (ref) {
        const candidate = parseInt(ref, 36);
        if (Number.isInteger(candidate) && candidate > 0) {
          const exists = db.prepare("SELECT 1 FROM users WHERE id = ?").get(candidate);
          if (exists) referredBy = candidate;
        }
      }
      const placeholderEmail = `tg-${payload.id}@telegram.local`;
      const result = stmts.createUser.run(
        placeholderEmail, PASSWORDLESS_HASH, "user", new Date().toISOString(), ip, "1.0",
      );
      const userId = result.lastInsertRowid as number;
      // Имя для отображения: «First Last» из Telegram, иначе @username — чтобы
      // в кабинете светилось живое имя, а не «tg-390502900».
      const displayName = [payload.first_name, payload.last_name].filter(Boolean).join(" ").trim()
        || payload.username || null;
      db.prepare(`
        UPDATE users SET telegram_id = ?, telegram_username = ?, display_name = ?, auth_method = 'telegram'
        WHERE id = ?
      `).run(payload.id, payload.username ?? null, displayName, userId);
      if (referredBy && referredBy !== userId) {
        db.prepare("UPDATE users SET referred_by = ? WHERE id = ?").run(referredBy, userId);
      }
      audit(db, { userId, action: "telegram_register", ip, requestId: req.requestId });
      user = db.prepare("SELECT * FROM users WHERE id = ?").get(userId) as UserRow;
    } else {
      // На каждом входе освежаем @username и имя — Telegram мог их сменить, и
      // существующие tg-аккаунты без display_name получат его задним числом.
      const displayName = [payload.first_name, payload.last_name].filter(Boolean).join(" ").trim()
        || payload.username || null;
      db.prepare("UPDATE users SET telegram_username = ?, display_name = COALESCE(?, display_name) WHERE id = ?")
        .run(payload.username ?? null, displayName, user.id);
    }

    rotateSession(req, res, user.id);
    const token = createAuthToken(user.id);
    const safeUser = stmts.getUserById.get(user.id);
    audit(db, { userId: user.id, action: "telegram_login", ip, requestId: req.requestId });
    res.json({ token, user: safeUser });
  });

  // ────────────────────────────────────────────────────────────────────────
  // Passwordless: SMS-OTP (step 1 — request)
  // POST /api/auth/passwordless/phone/start { phone, consent?, ref? }
  // sms-assistent.by sender; normalises BY phone formats; 30-second cooldown
  // per number (anti-spam, anti-burning provider credit).
  // ────────────────────────────────────────────────────────────────────────
  router.post("/passwordless/phone/start", validate(schemas.smsStart), async (req: AuthRequest, res) => {
    const ip = clientIp(req as Parameters<typeof clientIp>[0]);
    const { phone, ref } = req.body as { phone: string; consent?: true; ref?: string };

    const e164 = normalisePhone(phone);
    if (!e164 || !isAllowedPhone(e164)) {
      audit(db, { action: "sms_start_fail", target: "bad-phone", ip, requestId: req.requestId });
      return res.status(400).json({ error: "Введите корректный белорусский номер (+375…)" });
    }

    const cooldownCutoff = new Date(Date.now() - MAGIC_COOLDOWN_MS).toISOString();
    const recent = db.prepare(`
      SELECT 1 FROM auth_tokens
      WHERE kind = 'phone' AND identifier = ? AND created_at >= ?
    `).get(e164, cooldownCutoff);
    if (recent) {
      return res.json({ ok: true, cooldown: true });
    }

    // Per-IP daily ceiling — 5 SMS/24h from one IP. Prevents credit drain
    // attacks even before the legitimate 30s per-number cooldown bites.
    const dailyCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const dailyCount = (db.prepare(`
      SELECT COUNT(*) AS c FROM auth_tokens
      WHERE kind = 'phone' AND created_ip LIKE ? AND created_at >= ?
    `).get(`${ip}%`, dailyCutoff) as { c: number }).c;
    if (dailyCount >= 5) {
      audit(db, { action: "sms_start_throttle", target: ip, ip, requestId: req.requestId });
      return res.status(429).json({ error: "Слишком много SMS-запросов с этого устройства. Попробуйте позже." });
    }

    const code = String(Math.floor(100000 + Math.random() * 900000));
    const expiresAt = new Date(Date.now() + MAGIC_CODE_TTL_MS).toISOString();
    db.prepare(`
      INSERT INTO auth_tokens (kind, identifier, code_hash, expires_at, created_ip)
      VALUES ('phone', ?, ?, ?, ?)
    `).run(e164, hashCode(code, e164), expiresAt, ref ? `${ip}|ref=${ref}` : ip);

    audit(db, { action: "sms_start", target: e164.slice(0, 7) + "***", ip, requestId: req.requestId });

    // Russian SMS text — short, clear, includes brand for sender-recognition
    // when SMS is shown on the lock screen.
    const text = `ARdesign: код ${code}. Не сообщайте никому. Действителен 10 минут.`;
    sendSms(e164, text).then(r => {
      if (!r.ok) audit(db, { action: "sms_send_fail", target: r.reason ?? "unknown", ip });
    }).catch(() => {});

    res.json({ ok: true });
  });

  // ────────────────────────────────────────────────────────────────────────
  // Passwordless: SMS-OTP (step 2 — verify)
  // POST /api/auth/passwordless/phone/verify { phone, code }
  // ────────────────────────────────────────────────────────────────────────
  router.post("/passwordless/phone/verify", validate(schemas.smsVerify), (req: AuthRequest, res) => {
    const { phone, code } = req.body as { phone: string; code: string };
    const ip = clientIp(req as Parameters<typeof clientIp>[0]);

    const e164 = normalisePhone(phone);
    if (!e164) return res.status(400).json({ error: "Введите корректный номер телефона" });

    const tokenRow = db.prepare(`
      SELECT id, code_hash, attempts, expires_at, consumed_at, created_ip
      FROM auth_tokens
      WHERE kind = 'phone' AND identifier = ?
      ORDER BY id DESC LIMIT 1
    `).get(e164) as {
      id: number; code_hash: string; attempts: number;
      expires_at: string; consumed_at: string | null; created_ip: string;
    } | undefined;

    if (!tokenRow || tokenRow.consumed_at) {
      audit(db, { action: "sms_verify_fail", target: "no-token", ip });
      return res.status(400).json({ error: "Код не запрашивали или уже использован" });
    }
    if (new Date(tokenRow.expires_at).getTime() < Date.now()) {
      audit(db, { action: "sms_verify_fail", target: "expired", ip });
      return res.status(400).json({ error: "Код истёк, запросите новый" });
    }
    if (tokenRow.attempts >= MAGIC_MAX_ATTEMPTS) {
      audit(db, { action: "sms_verify_fail", target: "throttle", ip });
      return res.status(429).json({ error: "Слишком много попыток. Запросите новый код." });
    }

    const expected = hashCode(code, e164);
    db.prepare("UPDATE auth_tokens SET attempts = attempts + 1 WHERE id = ?").run(tokenRow.id);
    if (!crypto.timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(tokenRow.code_hash, "hex"))) {
      audit(db, { action: "sms_verify_fail", target: "bad-code", ip });
      return res.status(401).json({ error: "Неверный код" });
    }

    db.prepare("UPDATE auth_tokens SET consumed_at = CURRENT_TIMESTAMP WHERE id = ?").run(tokenRow.id);

    // Find existing user by phone (we synth email "tel-<digits>@phone.local"
    // for phone-only accounts, same pattern as Telegram).
    const placeholderEmail = `tel-${e164.replace(/[^\d]/g, "")}@phone.local`;
    let user = stmts.getUserByEmail.get(placeholderEmail) as UserRow | undefined;
    if (!user) {
      let referredBy: number | null = null;
      const refMatch = /ref=([0-9a-z]+)/i.exec(tokenRow.created_ip || "");
      if (refMatch) {
        const candidate = parseInt(refMatch[1], 36);
        if (Number.isInteger(candidate) && candidate > 0) {
          const exists = db.prepare("SELECT 1 FROM users WHERE id = ?").get(candidate);
          if (exists) referredBy = candidate;
        }
      }
      const result = stmts.createUser.run(placeholderEmail, PASSWORDLESS_HASH, "user", new Date().toISOString(), ip, "1.0");
      const userId = result.lastInsertRowid as number;
      db.prepare("UPDATE users SET auth_method = 'phone' WHERE id = ?").run(userId);
      if (referredBy && referredBy !== userId) {
        db.prepare("UPDATE users SET referred_by = ? WHERE id = ?").run(referredBy, userId);
      }
      audit(db, { userId, action: "sms_register", ip, requestId: req.requestId });
      user = stmts.getUserByEmail.get(placeholderEmail) as UserRow;
    }

    rotateSession(req, res, user.id);
    const token = createAuthToken(user.id);
    const safeUser = stmts.getUserById.get(user.id);
    audit(db, { userId: user.id, action: "sms_login", ip, requestId: req.requestId });
    res.json({ token, user: safeUser });
  });

  router.get("/me", authenticate, (req: AuthRequest, res) => {
    // is_owner + permissions — для UI (скрытие вкладок админки). telegram_id наружу не отдаём.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { telegram_id: _tg, is_owner: _io, ...safe } = req.user as NonNullable<typeof req.user>;
    const u = req.user as Parameters<typeof getPermissions>[1];
    res.json({ user: { ...safe, is_owner: isOwner(u), permissions: getPermissions(db, u) } });
  });

  // POST /api/auth/change-password { current_password?, new_password }
  // Если у юзера уже есть пароль — требуем current_password. Если аккаунт
  // passwordless (Telegram/email-magic, sentinel hash) — current не нужен
  // (это «установить пароль»). new_password >= 6 символов.
  router.post("/change-password", authenticate, async (req: AuthRequest, res) => {
    const { current_password, new_password } = req.body as { current_password?: string; new_password?: string };
    if (!new_password || new_password.length < 6) {
      return res.status(400).json({ error: "Новый пароль — минимум 6 символов" });
    }
    const row = db.prepare("SELECT password_hash FROM users WHERE id = ?").get(req.user!.id) as { password_hash?: string } | undefined;
    if (!row) return res.status(404).json({ error: "Пользователь не найден" });
    const hasPassword = !!row.password_hash && row.password_hash !== PASSWORDLESS_HASH;
    if (hasPassword) {
      if (!current_password) return res.status(400).json({ error: "Введите текущий пароль" });
      const ok = await bcrypt.compare(current_password, row.password_hash!);
      if (!ok) return res.status(403).json({ error: "Текущий пароль неверный" });
    }
    const newHash = await bcrypt.hash(new_password, 12);
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(newHash, req.user!.id);
    audit(db, { userId: req.user!.id, action: "password_changed", ip: clientIp(req as Parameters<typeof clientIp>[0]), requestId: req.requestId });
    res.json({ ok: true });
  });

  // GET /api/auth/check-invite?code=XXX — validate invite code (public, no auth)
  router.get("/check-invite", (req, res) => {
    const code = String(req.query.code ?? "").toUpperCase().trim();
    if (!code) return res.status(400).json({ error: "Введите код приглашения" });
    const row = db.prepare(`
      SELECT 1 FROM seller_invites
      WHERE code = ? AND (expires_at IS NULL OR expires_at > datetime('now'))
      AND used_count < max_uses
    `).get(code);
    if (row) res.json({ valid: true });
    else res.status(404).json({ valid: false, error: "Код недействителен" });
  });

  router.post("/logout", authenticate, (req: AuthRequest, res) => {
    const ip = clientIp(req as Parameters<typeof clientIp>[0]);
    audit(db, { userId: req.user?.id, action: "logout", ip, requestId: req.requestId });
    res.clearCookie("sid", CLEAR_SID_OPTS);
    res.json({ ok: true });
  });

  // POST /api/auth/become-seller — self-service seller role upgrade
  router.post("/become-seller", authenticate, (req: AuthRequest, res) => {
    const userId = req.user!.id;
    const ip = clientIp(req as Parameters<typeof clientIp>[0]);
    if (req.user!.role !== "user") {
      return res.status(400).json({ error: "Вы уже продавец или администратор" });
    }
    db.prepare("UPDATE users SET role = 'seller' WHERE id = ?").run(userId);
    audit(db, { userId, action: "role_change", target: "seller", ip, requestId: req.requestId });
    notifyNewSeller(req.user!.email).catch(() => {});
    res.json({ ok: true });
  });

  // GET /api/auth/export — right to data portability (Закон РБ №99-З, ст. 10, пп. 1.3)
  // Returns all personal data held for this user as a JSON object.
  router.get("/export", authenticate, (req: AuthRequest, res) => {
    const userId = req.user!.id;
    const ip = clientIp(req as Parameters<typeof clientIp>[0]);
    audit(db, { userId, action: "data_export", ip, requestId: req.requestId });

    const user    = db.prepare("SELECT id, email, role, consent_given_at, consent_version, created_at FROM users WHERE id = ?").get(userId);
    const arViews = db.prepare("SELECT model_id, created_at FROM ar_views WHERE user_id = ?").all(userId);
    const reviews = db.prepare("SELECT product_id, rating, text, created_at FROM reviews WHERE user_id = ?").all(userId);
    const wishlist = db.prepare("SELECT product_id, created_at FROM wishlist WHERE user_id = ?").all(userId);
    const referrals = db.prepare("SELECT slug, model_id, discount_percent, created_at FROM referral_links WHERE seller_id = ?").all(userId);

    res.setHeader("Content-Disposition", `attachment; filename="ardesign-data-${userId}.json"`);
    res.json({
      exported_at: new Date().toISOString(),
      legal_basis: "Закон РБ №99-З от 07.05.2021, ст. 10 (право субъекта персональных данных)",
      account: user,
      ar_views: arViews,
      reviews,
      wishlist,
      referral_links: referrals,
    });
  });

  // DELETE /api/auth/account — right to erasure (Закон РБ №99-З, ст. 10)
  router.delete("/account", authenticate, (req: AuthRequest, res) => {
    const userId = req.user!.id;
    const ip = clientIp(req as Parameters<typeof clientIp>[0]);
    // Write audit record BEFORE deleting user (foreign key may cascade)
    audit(db, { userId, action: "account_delete", ip, requestId: req.requestId });
    db.transaction(() => {
      // Anonymise — do not hard-delete records that break referential integrity
      db.prepare("UPDATE reviews SET user_id = NULL WHERE user_id = ?").run(userId);
      db.prepare("UPDATE ar_views SET user_id = NULL WHERE user_id = ?").run(userId);
      // Soft-delete referral links (preserve click history/analytics)
      db.prepare("UPDATE referral_links SET is_active = 0 WHERE seller_id = ?").run(userId);
      // Anonymise AR history thumbnails
      db.prepare("DELETE FROM ar_history WHERE user_id = ?").run(userId);
      // Remove active sessions
      db.prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);
      // Finally remove the user row
      db.prepare("DELETE FROM users WHERE id = ?").run(userId);
    })();
    res.clearCookie("sid", CLEAR_SID_OPTS);
    res.json({ ok: true });
  });

  return router;
}
