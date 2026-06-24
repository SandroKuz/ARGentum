import { useEffect, useRef, useState } from "react";
import {
  startEmailMagic,
  verifyEmailMagic,
  startPhoneSms,
  verifyPhoneSms,
  loginWithTelegram,
  isApiError,
  type TelegramAuthPayload,
} from "../lib/api";
import type { User } from "../types";

/**
 * PasswordlessLogin — Telegram one-tap + email magic-code + SMS-OTP.
 *
 * Master-prompt: «мягкий аккаунт», три канала на выбор. This is mounted on
 * AuthPage above the existing email+password form so legacy sellers keep
 * their access path.
 *
 * Tabs «Telegram / Email / Телефон» switch the body. Each channel uses the
 * same two-step UI (identifier → 6-digit code).
 */
interface Props {
  /** Called once we have a session (token saved). Parent should reload /me / route.
   *  user передаётся — родитель должен ВЫЗВАТЬ setUser(user) сам, иначе race:
   *  navigate уйдёт раньше, чем SessionContext подхватит auth → редирект назад. */
  onSuccess: (user?: User) => void;
  /** Optional referral code (?ref=...) propagated to first-time create. */
  ref?: string;
}

type Channel = "telegram" | "email" | "phone";

const TG_BOT_USERNAME = (import.meta as unknown as { env: Record<string, string | undefined> })
  .env.VITE_TG_BOT_USERNAME;

declare global {
  interface Window {
    onTelegramAuth?: (user: TelegramAuthPayload) => void;
  }
}

export function PasswordlessLogin({ onSuccess, ref }: Props) {
  // tgUnavailable — виджет Telegram грузится, но bot domain не сматчен (Bot
  // domain invalid). Это server-side config на стороне @BotFather, не код.
  // Чтобы не пугать пользователя tech-ошибкой, скрываем таб и переключаем
  // на email при детекте ошибки рендера (или таймаута).
  const [tgUnavailable, setTgUnavailable] = useState(false);
  const tgEnabled = !!TG_BOT_USERNAME && !tgUnavailable;

  // Default tab — ВСЕГДА email. Telegram-виджет рендерит «Bot domain invalid»
  // прямо в свой cross-origin iframe (текст оттуда мы прочитать не можем),
  // поэтому если domain в @BotFather не совпадает — ошибку видел бы КАЖДЫЙ
  // посетитель на дефолтном табе. Email-first = ноль риска: Telegram-виджет
  // монтируется только когда пользователь сам кликнет таб (blast radius ↓).
  const [channel, setChannel] = useState<Channel>("email");
  const [step, setStep]   = useState<"id" | "code">("id");
  const [id, setId]       = useState("");    // email OR phone — depends on channel
  const [code, setCode]   = useState("");
  const [busy, setBusy]   = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo]   = useState("");
  const codeRef = useRef<HTMLInputElement>(null);

  // Telegram widget — mount once on first switch to its tab (or on mount when
  // it's the default tab). С 5-сек таймаутом: если iframe не появился в слоте
  // за это время — показываем фикс-инструкцию (обычно причина — не задан
  // domain в @BotFather → /setdomain → ardesign.by).
  useEffect(() => {
    if (channel !== "telegram" || !TG_BOT_USERNAME) return;
    window.onTelegramAuth = async (user) => {
      setBusy(true); setError(""); setInfo("");
      try {
        const me = await loginWithTelegram(user, ref);
        onSuccess(me);
      } catch (err) {
        setError(isApiError(err) ? err.message : "Ошибка входа через Telegram");
      } finally { setBusy(false); }
    };
    const slot = document.getElementById("tg-login-slot");
    if (slot && !slot.querySelector("script")) {
      const s = document.createElement("script");
      s.src = "https://telegram.org/js/telegram-widget.js?22";
      s.async = true;
      s.setAttribute("data-telegram-login", TG_BOT_USERNAME);
      s.setAttribute("data-size", "large");
      s.setAttribute("data-radius", "100");
      s.setAttribute("data-onauth", "onTelegramAuth(user)");
      s.setAttribute("data-request-access", "write");
      s.onerror = () => { setTgUnavailable(true); setChannel("email"); };
      slot.appendChild(s);

      // Таймаут: если за 5с в слоте не появился iframe виджета — Telegram
      // вернул «Bot domain invalid» внутри cross-origin iframe (мы это не
      // видим), либо скрипт не дошёл. Показываем фикс-инструкцию вместо
      // молчания (раньше: «кнопка есть, при нажатии ничего не появляется»).
      const timer = window.setTimeout(() => {
        const iframe = slot.querySelector("iframe");
        if (!iframe) {
          setError(
            "Виджет Telegram не загрузился. Скорее всего у бота не задан domain. " +
            "В @BotFather: /setdomain → выберите бота → ardesign.by. После этого обновите страницу.",
          );
        }
      }, 5000);
      return () => { window.clearTimeout(timer); delete window.onTelegramAuth; };
    }
    return () => { delete window.onTelegramAuth; };
  }, [channel, onSuccess, ref]);

  // Reset two-step state when switching tabs.
  const switchTab = (c: Channel) => {
    setChannel(c); setStep("id"); setId(""); setCode(""); setError(""); setInfo("");
  };

  const requestCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setBusy(true); setError(""); setInfo("");
    try {
      if (channel === "email") await startEmailMagic(id, ref);
      else                     await startPhoneSms(id, ref);
      setInfo(channel === "email" ? "Код отправлен на почту. Проверь входящие." : "SMS с кодом отправлено на номер.");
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
      const me = channel === "email"
        ? await verifyEmailMagic(id, code)
        : await verifyPhoneSms(id, code);
      onSuccess(me);
    } catch (err) {
      setError(isApiError(err) ? err.message : "Неверный код");
    } finally { setBusy(false); }
  };

  return (
    <div className="pwl">
      <div className="pwl-tabs" role="tablist" aria-label="Способ входа">
        {tgEnabled && (
          <button type="button" role="tab" aria-selected={channel === "telegram"}
            className={`pwl-tab ${channel === "telegram" ? "pwl-tab--on" : ""}`}
            onClick={() => switchTab("telegram")} disabled={busy}>
            Telegram
          </button>
        )}
        <button type="button" role="tab" aria-selected={channel === "email"}
          className={`pwl-tab ${channel === "email" ? "pwl-tab--on" : ""}`}
          onClick={() => switchTab("email")} disabled={busy}>
          Email
        </button>
        <button type="button" role="tab" aria-selected={channel === "phone"}
          className={`pwl-tab ${channel === "phone" ? "pwl-tab--on" : ""}`}
          onClick={() => switchTab("phone")} disabled={busy}>
          Телефон
        </button>
      </div>

      {channel === "telegram" && tgEnabled && (
        <div className="pwl-tg-row">
          <div id="tg-login-slot" />
          {error && (
            <div className="pwl-tg-error" role="alert">
              <strong>Вход через Telegram не удался.</strong>
              <span>{error}</span>
              <span className="pwl-tg-hint">
                Попробуй вход по Email — кнопка справа.
              </span>
            </div>
          )}
        </div>
      )}

      {(channel === "email" || channel === "phone") && step === "id" && (
        <form onSubmit={requestCode} className="pwl-form">
          <label className="pwl-label" htmlFor="pwl-id">
            {channel === "email" ? "Войти по email" : "Войти по телефону"}
          </label>
          <div className="pwl-row">
            <input
              id="pwl-id"
              type={channel === "email" ? "email" : "tel"}
              inputMode={channel === "email" ? "email" : "tel"}
              autoComplete={channel === "email" ? "email" : "tel"}
              required
              className="pwl-input"
              placeholder={channel === "email" ? "ты@почта.by" : "+375 29 123-45-67"}
              value={id}
              onChange={e => setId(e.target.value)}
              disabled={busy}
            />
            <button type="submit" className="pwl-cta" disabled={busy || !id}>
              {busy ? "…" : "Прислать код"}
            </button>
          </div>
          <p className="pwl-hint">
            {channel === "email"
              ? "Пришлём 6-значный код на почту. Без пароля."
              : "Пришлём 6-значный SMS-код. Поддерживаем номера +375."}
          </p>
        </form>
      )}

      {(channel === "email" || channel === "phone") && step === "code" && (
        <form onSubmit={submitCode} className="pwl-form">
          <label className="pwl-label" htmlFor="pwl-code">
            Код {channel === "email" ? "из письма" : "из SMS"} для <strong>{id}</strong>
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
            onClick={() => { setStep("id"); setCode(""); setInfo(""); setError(""); }}
            disabled={busy}
          >
            ← Изменить {channel === "email" ? "адрес" : "номер"}
          </button>
        </form>
      )}

      {info  && <p className="pwl-info">{info}</p>}
      {error && <p className="pwl-error">{error}</p>}
    </div>
  );
}
