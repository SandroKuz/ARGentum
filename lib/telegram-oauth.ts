/**
 * Telegram Login Widget verification — server-side HMAC check.
 *
 * Per https://core.telegram.org/widgets/login#checking-authorization, the
 * Login Widget POSTs a payload whose authenticity is proven by an HMAC-SHA256
 * over a sorted "key=value\n…" string, using SHA-256(bot_token) as the key.
 *
 * We never trust the client-side payload — every login goes through this
 * verifier before we mint a session or look up / create the user.
 */
import crypto from "crypto";

export interface TgPayload {
  id:         number;
  first_name?: string;
  last_name?:  string;
  username?:   string;
  photo_url?:  string;
  auth_date:   number; // unix seconds
  hash:        string;
}

/** Max age of a Telegram auth payload (Telegram recommends 1 day). */
const MAX_AGE_SEC = 24 * 60 * 60;

export function verifyTelegramPayload(payload: TgPayload, botToken: string): { ok: true } | { ok: false; reason: string } {
  if (!botToken) return { ok: false, reason: "bot_token missing" };
  if (!payload?.hash) return { ok: false, reason: "no hash" };
  if (typeof payload.id !== "number") return { ok: false, reason: "no id" };
  if (typeof payload.auth_date !== "number") return { ok: false, reason: "no auth_date" };

  const now = Math.floor(Date.now() / 1000);
  if (now - payload.auth_date > MAX_AGE_SEC) return { ok: false, reason: "auth_date stale" };
  if (payload.auth_date - now > 60)          return { ok: false, reason: "auth_date in future" };

  // Build the data-check string per Telegram spec: every non-hash field as
  // "key=value", sorted alphabetically, joined by \n.
  const checkPairs: string[] = [];
  for (const k of Object.keys(payload).sort()) {
    if (k === "hash") continue;
    const v = (payload as unknown as Record<string, unknown>)[k];
    if (v === undefined || v === null) continue;
    checkPairs.push(`${k}=${String(v)}`);
  }
  const dataCheckString = checkPairs.join("\n");

  const secretKey = crypto.createHash("sha256").update(botToken).digest();
  const expected = crypto.createHmac("sha256", secretKey).update(dataCheckString).digest("hex");

  if (!crypto.timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(payload.hash, "hex"))) {
    return { ok: false, reason: "hash mismatch" };
  }
  return { ok: true };
}
