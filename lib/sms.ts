/**
 * SMS provider — provider-agnostic HTTP client.
 *
 * Designed so we can swap providers via .env without code changes. Two modes:
 *
 *   SMS_PROVIDER_MODE=get  (default, backwards-compatible)
 *     GET <SMS_PROVIDER_URL>?user=…&password=…&recipient=…&message=…&sender=…
 *     (matches the GET-style query-param APIs common to Belarus SMS gateways.)
 *
 *   SMS_PROVIDER_MODE=post-json
 *     POST <SMS_PROVIDER_URL>
 *     Headers: Authorization: Bearer <SMS_PROVIDER_TOKEN>  (if set)
 *              OR Basic <base64(user:pass)>                (if user/pass set)
 *     Body: { from: SMS_SENDER, to, text }                 (override field
 *              names via SMS_FIELD_TO / SMS_FIELD_TEXT / SMS_FIELD_FROM)
 *
 * Founder is NOT locked to any specific provider — picking one is an .env
 * decision, not a code decision. See docs/LAUNCH-CHECKLIST-BY.md for the
 * list of criteria when choosing a Belarus SMS provider.
 *
 * If neither USER/PASS nor TOKEN is set, sendSms is a no-op that logs the
 * OTP to stdout — same dev-mode pattern as lib/email.ts.
 */

const PROVIDER_URL  = process.env.SMS_PROVIDER_URL  || "";
const PROVIDER_MODE = (process.env.SMS_PROVIDER_MODE || "get").toLowerCase() as "get" | "post-json";
const USERNAME      = process.env.SMS_PROVIDER_USER  || "";
const PASSWORD      = process.env.SMS_PROVIDER_PASS  || "";
const TOKEN         = process.env.SMS_PROVIDER_TOKEN || "";
const SENDER        = process.env.SMS_SENDER         || "ARdesign";

// Field-name overrides for post-json mode (some APIs use phone/msg/sender etc).
const F_TO   = process.env.SMS_FIELD_TO   || "to";
const F_TEXT = process.env.SMS_FIELD_TEXT || "text";
const F_FROM = process.env.SMS_FIELD_FROM || "from";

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

/** Has the provider been configured (any auth method)? */
function isConfigured(): boolean {
  if (!PROVIDER_URL) return false;
  if (TOKEN) return true;
  if (USERNAME && PASSWORD) return true;
  return false;
}

async function sendGet(to: string, text: string): Promise<SmsResult> {
  const url = new URL(PROVIDER_URL);
  // Common BY-provider param names. If the chosen provider uses different
  // names, override via SMS_PROVIDER_URL with the params baked in OR switch
  // to post-json mode.
  if (USERNAME) url.searchParams.set("user", USERNAME);
  if (PASSWORD) url.searchParams.set("password", PASSWORD);
  if (TOKEN)    url.searchParams.set("token", TOKEN);
  url.searchParams.set("recipient", to);
  url.searchParams.set("message", text);
  url.searchParams.set("sender", SENDER);
  const resp = await fetch(url.toString(), { method: "GET", signal: AbortSignal.timeout(8000) });
  if (!resp.ok) return { ok: false, reason: `http_${resp.status}` };
  const body = await resp.text();
  if (/error/i.test(body)) return { ok: false, reason: body.slice(0, 80) };
  return { ok: true };
}

async function sendPostJson(to: string, text: string): Promise<SmsResult> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (TOKEN) {
    headers["Authorization"] = `Bearer ${TOKEN}`;
  } else if (USERNAME && PASSWORD) {
    headers["Authorization"] = "Basic " + Buffer.from(`${USERNAME}:${PASSWORD}`).toString("base64");
  }
  const payload: Record<string, string> = {};
  payload[F_TO]   = to;
  payload[F_TEXT] = text;
  payload[F_FROM] = SENDER;
  const resp = await fetch(PROVIDER_URL, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(8000),
  });
  if (!resp.ok) {
    const t = await resp.text().catch(() => "");
    return { ok: false, reason: `http_${resp.status}${t ? `:${t.slice(0, 60)}` : ""}` };
  }
  return { ok: true };
}

export async function sendSms(to: string, text: string): Promise<SmsResult> {
  // Dev-mode: print to console, never reach the network. Lets us QA the auth
  // flow locally without burning provider credit.
  if (!isConfigured()) {
    console.warn(`[sms] no provider configured — would send to ${to}: ${text}`);
    return { ok: true, reason: "dev-mode-noop" };
  }
  try {
    return PROVIDER_MODE === "post-json"
      ? await sendPostJson(to, text)
      : await sendGet(to, text);
  } catch (err) {
    return { ok: false, reason: (err as Error).message.slice(0, 80) };
  }
}
