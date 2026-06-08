/**
 * SMS provider — sms-assistent.by (Belarusian).
 *
 * Why this provider:
 *   · HTTP-API (no SOAP, no XML), JSON-returning endpoint.
 *   · РБ-локальный → дешевле для МТС/А1/life:) (~0,025 BYN/SMS).
 *   · Поддерживает alpha-sender (отправитель "ARdesign").
 *   · Не требует подписания договоров до пилота (можно стартовать на test-balance).
 * Docs: https://sms-assistent.by/api/v1/
 *
 * If SMS_PROVIDER_USER / SMS_PROVIDER_PASS are not set, sendSms is a no-op
 * that logs the OTP to stdout — same dev-mode pattern as lib/email.ts.
 */

const API_BASE = process.env.SMS_PROVIDER_URL || "https://userarea.sms-assistent.by/api/v1/send_sms";
const USERNAME = process.env.SMS_PROVIDER_USER || "";
const PASSWORD = process.env.SMS_PROVIDER_PASS || "";
const SENDER   = process.env.SMS_SENDER || "ARdesign";

/**
 * Whitelist Belarus + Russia + Ukraine + Poland + Lithuania for now.
 * Other countries can be added once we expand. Phone must already be in E.164.
 */
const ALLOWED_CC = /^\+(375|7|380|48|370)\d{7,12}$/;

export interface SmsResult {
  ok: boolean;
  reason?: string;
}

/** Normalise common Belarus phone formats to strict E.164 (+375…). */
export function normalisePhone(raw: string): string | null {
  const digits = raw.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) return digits;
  // 80291234567, 8 0 29… → +375 29 …
  if (/^80\d{9}$/.test(digits)) return "+375" + digits.slice(2);
  // 375…
  if (/^375\d{9}$/.test(digits)) return "+" + digits;
  // 29/33/44/25 без кода страны → +375
  if (/^(29|33|44|25)\d{7}$/.test(digits)) return "+375" + digits;
  return null;
}

export function isAllowedPhone(e164: string): boolean {
  return ALLOWED_CC.test(e164);
}

export async function sendSms(to: string, text: string): Promise<SmsResult> {
  // Dev-mode: print to console, never reach the network. Lets us QA the auth
  // flow locally without burning provider credit.
  if (!USERNAME || !PASSWORD) {
    console.warn(`[sms] no provider configured — would send to ${to}: ${text}`);
    return { ok: true, reason: "dev-mode-noop" };
  }
  try {
    const url = new URL(API_BASE);
    url.searchParams.set("user", USERNAME);
    url.searchParams.set("password", PASSWORD);
    url.searchParams.set("recipient", to);
    url.searchParams.set("message", text);
    url.searchParams.set("sender", SENDER);
    const resp = await fetch(url.toString(), {
      method: "GET",
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) return { ok: false, reason: `http_${resp.status}` };
    const body = await resp.text();
    // Provider returns "<status>OK</status>..." on success, "<error>…</error>" on fail.
    if (/error/i.test(body)) return { ok: false, reason: body.slice(0, 80) };
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: (err as Error).message.slice(0, 80) };
  }
}
