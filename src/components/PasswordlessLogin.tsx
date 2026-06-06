import { useEffect, useRef, useState } from "react";
import {
  startEmailMagic,
  verifyEmailMagic,
  loginWithTelegram,
  isApiError,
  type TelegramAuthPayload,
} from "../lib/api";

/**
 * PasswordlessLogin — Telegram one-tap + email magic-code.
 *
 * Master-prompt: buyers should sign in with as little friction as possible
 * (мягкий аккаунт). This is mounted on AuthPage above the email+password form
 * so existing seller accounts keep working unchanged.
 *
 * Telegram: official Login Widget script injected into a div. The widget calls
 * window.onTelegramAuth(payload) → we POST to /api/auth/telegram. Disabled
 * gracefully (with helper text) when VITE_TG_BOT_USERNAME isn't set.
 *
 * Email magic-code: two-step UI inside the same card — enter email → request
 * code → enter 6 digits → signed in. Resend cooldown handled by the server.
 */
interface Props {
  /** Called once we have a session (token saved). Parent should reload /me / route. */
  onSuccess: () => void;
  /** Optional referral code (?ref=...) propagated to first-time create. */
  ref?: string;
}

const TG_BOT_USERNAME = (import.meta as unknown as { env: Record<string, string | undefined> })
  .env.VITE_TG_BOT_USERNAME;

declare global {
  interface Window {
    onTelegramAuth?: (user: TelegramAuthPayload) => void;
  }
}

export function PasswordlessLogin({ onSuccess, ref }: Props) {
  const [step, setStep]   = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode]   = useState("");
  const [busy, setBusy]   = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo]   = useState("");
  const codeRef = useRef<HTMLInputElement>(null);

  // Telegram widget — only mount when we have a configured bot username.
  useEffect(() => {
    if (!TG_BOT_USERNAME) return;
    window.onTelegramAuth = async (user) => {
      setBusy(true); setError(""); setInfo("");
      try {
        await loginWithTelegram(user, ref);
        onSuccess();
      } catch (err) {
        setError(isApiError(err) ? err.message : "Ошибка входа через Telegram");
      } finally { setBusy(false); }
    };
    const s = document.createElement("script");
    s.src = "https://telegram.org/js/telegram-widget.js?22";
    s.async = true;
    s.setAttribute("data-telegram-login", TG_BOT_USERNAME);
    s.setAttribute("data-size", "large");
    s.setAttribute("data-radius", "100");
    s.setAttribute("data-onauth", "onTelegramAuth(user)");
    s.setAttribute("data-request-access", "write");
    document.getElementById("tg-login-slot")?.appendChild(s);
    return () => {
      delete window.onTelegramAuth;
      document.getElementById("tg-login-slot")?.replaceChildren();
    };
  }, [onSuccess, ref]);

  const requestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    setBusy(true); setError(""); setInfo("");
    try {
      await startEmailMagic(email, ref);
      setInfo("Код отправлен на почту. Проверь входящие.");
      setStep("code");
      setTimeout(() => codeRef.current?.focus(), 50);
    } catch (err) {
      setError(isApiError(err) ? err.message : "Не удалось отправить код");
    } finally { setBusy(false); }
  };

  const submitCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (code.length !== 6) return;
    setBusy(true); setError("");
    try {
      await verifyEmailMagic(email, code);
      onSuccess();
    } catch (err) {
      setError(isApiError(err) ? err.message : "Неверный код");
    } finally { setBusy(false); }
  };

  return (
    <div className="pwl">
      {TG_BOT_USERNAME && (
        <>
          <div className="pwl-tg-row">
            <div id="tg-login-slot" />
          </div>
          <div className="pwl-or"><span>или</span></div>
        </>
      )}

      {step === "email" ? (
        <form onSubmit={requestCode} className="pwl-form">
          <label className="pwl-label" htmlFor="pwl-email">Войти по email</label>
          <div className="pwl-row">
            <input
              id="pwl-email"
              type="email" required autoComplete="email" inputMode="email"
              className="pwl-input"
              placeholder="ты@почта.by"
              value={email}
              onChange={e => setEmail(e.target.value)}
              disabled={busy}
            />
            <button type="submit" className="pwl-cta" disabled={busy || !email}>
              {busy ? "…" : "Прислать код"}
            </button>
          </div>
          <p className="pwl-hint">Пришлём 6-значный код. Без пароля, без СМС.</p>
        </form>
      ) : (
        <form onSubmit={submitCode} className="pwl-form">
          <label className="pwl-label" htmlFor="pwl-code">
            Код из письма для <strong>{email}</strong>
          </label>
          <div className="pwl-row">
            <input
              id="pwl-code"
              ref={codeRef}
              type="text" inputMode="numeric" autoComplete="one-time-code"
              maxLength={6} pattern="\d{6}"
              className="pwl-input pwl-input--code"
              placeholder="000000"
              value={code}
              onChange={e => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              disabled={busy}
            />
            <button type="submit" className="pwl-cta" disabled={busy || code.length !== 6}>
              {busy ? "…" : "Войти"}
            </button>
          </div>
          <button
            type="button" className="pwl-link"
            onClick={() => { setStep("email"); setCode(""); setInfo(""); setError(""); }}
            disabled={busy}
          >
            ← Другой адрес
          </button>
        </form>
      )}

      {info  && <p className="pwl-info">{info}</p>}
      {error && <p className="pwl-error">{error}</p>}
    </div>
  );
}
