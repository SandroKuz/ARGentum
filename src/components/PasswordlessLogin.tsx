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
  // Default tab — ВСЕГДА email. Telegram-виджет рендерит «Bot domain invalid»
  // прямо в свой cross-origin iframe (текст оттуда мы прочитать не можем),
  // поэтому если domain в @BotFather не совпадает — ошибку видел бы КАЖДЫЙ
  // посетитель на дефолтном табе. Email-first = ноль риска: Telegram-виджет
  // монтируется только когда пользователь сам кликнет таб (blast radius ↓).
  const tgEnabled = !!TG_BOT_USERNAME;
  // tgError — конкретный текст ошибки виджета (раньше тут скрывали саму
  // кнопку и переключали на email — пользователь жаловался «кнопка пропадает
  // при клике»). Теперь кнопка ВИДНА, рядом — fallback «вход через бота».
  const [tgError, setTgError] = useState<string | null>(null);
  const [channel, setChannel] = useState<Channel>("email");
  const [step, setStep]   = useState<"id" | "code">("id");
  const [id, setId]       = useState("");    // email OR phone — depends on channel
  const [code, setCode]   = useState("");
  const [busy, setBusy]   = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo]   = useState("");
  const codeRef = useRef<HTMLInputElement>(null);

  // Telegram widget mount. Логика: НЕ прячем кнопку при ошибке (раньше
  // setTgUnavailable=true делал её невидимой — пользователь жаловался
  // «нажимаю → пропадает»). Вместо этого пишем понятную ошибку в tgError
  // и показываем fallback «вход через бота» (работает БЕЗ виджета и
  // настройки /setdomain — через t.me/<bot>?start=login_<token>).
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
      // НЕ прячем — только помечаем ошибку. Bot-fallback всё равно покажется.
      s.onerror = () => setTgError("Скрипт виджета Telegram не загрузился (возможно сеть). Используйте «вход через бота» ниже.");
      slot.appendChild(s);

      // Таймаут: если за 5с в слоте не появился iframe — пишем подсказку
      // про /setdomain в @BotFather (НЕ прячем кнопку).
      const timer = window.setTimeout(() => {
        const iframe = slot.querySelector("iframe");
        if (!iframe) {
          setTgError("Виджет не отрисовался. В @BotFather задайте /setdomain → ardesign.by. Пока используйте «вход через бота» ниже.");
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
          {tgError && <div className="pwl-tg-error" role="alert"><span>{tgError}</span></div>}
          {error && (
            <div className="pwl-tg-error" role="alert">
              <strong>Вход через Telegram не удался.</strong>
              <span>{error}</span>
            </div>
          )}
          {/* Bot-fallback: работает БЕЗ виджета и /setdomain. Кликаем →
              сервер генерит one-time login-token → открываем
              t.me/<bot>?start=login_<token> → бот идентифицирует юзера и
              создаёт сессию через webhook (см. routes/telegram.ts /start). */}
          <button
            type="button"
            className="pwl-cta pwl-cta--tg-bot"
            disabled={busy}
            onClick={async () => {
              setBusy(true); setError(""); setTgError(null); setInfo("");
              try {
                const r = await fetch("/api/auth/telegram-bot/start", { method: "POST" });
                if (!r.ok) throw new Error(`HTTP ${r.status}`);
                const { url } = await r.json() as { url: string };
                const token = url.split("login_")[1];
                // Открываем t.me — мобильный Telegram перехватит deeplink.
                window.open(url, "_blank", "noopener");
                setInfo("Откройте Telegram, нажмите «Start» в чате с ботом — мы автоматически зайдём.");
                // Поллинг каждые 2с в течение 5 мин: как только webhook
                // проставит sid в токене → /poll вернёт ok+user, ставим cookie.
                const started = Date.now();
                const poll = async () => {
                  if (Date.now() - started > 5 * 60 * 1000) {
                    setError("Время вышло. Попробуйте ещё раз.");
                    setBusy(false); return;
                  }
                  try {
                    const pr = await fetch(`/api/auth/telegram-bot/poll?token=${token}`);
                    if (pr.status === 410) { setError("Ссылка устарела."); setBusy(false); return; }
                    if (pr.ok) {
                      const d = await pr.json() as { ok: boolean; user?: User };
                      if (d.ok && d.user) { onSuccess(d.user); return; }
                    }
                  } catch { /* network blip — продолжим */ }
                  window.setTimeout(poll, 2000);
                };
                window.setTimeout(poll, 2000);
              } catch (e) {
                setError("Не удалось создать сессию: " + (e as Error).message);
                setBusy(false);
              }
            }}
          >
            Войти через бота @{TG_BOT_USERNAME}
          </button>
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
