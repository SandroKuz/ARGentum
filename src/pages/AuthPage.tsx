import React, { useState, useMemo } from "react";
import { useLocation, useSearchParams, Link, useNavigate } from "react-router-dom";
import { login, register, isApiError } from "../lib/api";
import { metrica } from "../lib/metrica";
import { useSession } from "../hooks/useSession";
import { useLocale } from "../hooks/useLocale";
import { Logo } from "../components/Logo";
import { MetaTags } from "../components/MetaTags";
import { PasswordlessLogin } from "../components/PasswordlessLogin";

export function AuthPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { setUser, refreshQuota } = useSession();
  const { t } = useLocale();
  const isRegister = location.pathname === "/register";
  // ?ref=<base36-of-inviter-id> — gives the inviter +1 AR credit when this
  // user completes their first AR placement (handled server-side in routes/ar.ts)
  const [searchParams] = useSearchParams();
  const refCode = useMemo(() => {
    const r = searchParams.get("ref");
    return r && /^[0-9a-z]{1,8}$/i.test(r) ? r : undefined;
  }, [searchParams]);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [consent, setConsent] = useState(false);
  // Инвайт авто-подставляется из ?invite=КОД (ссылка из Telegram-заявки).
  // Если код есть → регистрация продавца (сервер определяет роль по коду),
  // иначе → покупатель. Тумблера роли НЕТ: продавец ТОЛЬКО по инвайту.
  const [inviteCode, setInviteCode] = useState(() => (searchParams.get("invite") || "").toUpperCase());
  const [inviteValid, setInviteValid] = useState<boolean | null>(null);
  // Раскрыть блок инвайта если код пришёл в URL ИЛИ юзер сам кликнул «я продавец».
  const [showInvite, setShowInvite] = useState(() => !!searchParams.get("invite"));
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  // Вход: основной путь — код (Telegram / почта / телефон). Пароль — по
  // раскрытию: раньше на экране было ДВА поля email и три способа сразу.
  // Регистрация — форма открыта всегда.
  const [pwOpen, setPwOpen] = useState(isRegister);

  // Support redirect-back after auth guard: /login?from=/dashboard
  // Security: validate redirect path is same-origin (must start with / and not contain ://)
  const rawFrom = new URLSearchParams(location.search).get("from");
  const from = rawFrom && /^\/[^/]/.test(rawFrom) && !rawFrom.includes("://") ? rawFrom : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (isRegister && !consent) {
      setError(t("auth.consent_error"));
      return;
    }
    setLoading(true);
    try {
      const user = isRegister
        // role="user" всегда — сервер сам апгрейдит до seller если инвайт
        // валиден (routes/auth.ts: role = inviteRow ? "seller" : "user").
        ? await register(email, password, "user", inviteCode.trim() || undefined, refCode)
        : await login(email, password);
      setUser(user);
      await refreshQuota();
      if (isRegister) {
        metrica.register();
        navigate("/onboarding");
      } else if (from) {
        navigate(from, { replace: true });
      } else {
        // Role-based redirect:
        //   admin   → /admin (единый кабинет управления — фидбек «не переключать»)
        //   seller  → /dashboard
        //   buyer   → /entrance
        navigate(user.role === "admin" ? "/admin"
          : user.role === "seller" ? "/dashboard"
          : "/entrance");
      }
    } catch (err: unknown) {
      const msg = isApiError(err) ? (err.body?.error as string | undefined) ?? err.message : (err instanceof Error ? err.message : t("auth.error_generic"));
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-v2-page sr sr-auth">
      <MetaTags
        title={isRegister ? t("auth.meta_register") : t("auth.meta_login")}
        description={t("auth.meta_desc")}
      />
      {/* Back */}
      <nav aria-label="Назад">
        <Link to="/" className="auth-v2-back" aria-label="На главную">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
      </nav>

      <main className="auth-v2-card">
        {/* Logo */}
        <div className="auth-v2-logo"><Logo size={40} withText={true} animate /></div>

        {/* Title */}
        <h1 className="auth-v2-title">{isRegister ? t("auth.register_title") : t("auth.login_title")}</h1>
        <p className="auth-v2-sub">
          {isRegister ? t("auth.register_sub") : t("auth.login_sub")}
        </p>

        {/* Passwordless block — Telegram one-tap + email magic-code. Shown for
            the buyer-side /login. Sellers still need the password form below
            (their accounts use invite-code flow with passwords). */}
        {!isRegister && (
          <>
            <PasswordlessLogin
              onSuccess={(me) => {
                // ВАЖНО: setUser до navigate — иначе таргет-страница увидит
                // user=null (SessionContext не успел обновиться), сработает
                // useAuthGuard → редирект назад на /login.
                if (me) setUser(me);
                // `from` — уже проверенный same-origin путь (см. выше). Раньше
                // здесь брался сырой ?from= без проверки.
                navigate(from || (
                  me?.role === "admin" ? "/admin"
                  : me?.role === "seller" ? "/dashboard"
                  : "/"
                ), { replace: true });
              }}
              ref={refCode}
            />
            {!pwOpen && (
              <button type="button" className="sr-auth-pw-toggle" onClick={() => setPwOpen(true)} aria-expanded={false}>
                Войти с паролем
              </button>
            )}
            {pwOpen && <div className="auth-v2-divider"><span>или почта + пароль</span></div>}
          </>
        )}

        {pwOpen && (
        <form className="auth-v2-form" onSubmit={handleSubmit}>
          <div className="auth-v2-field">
            <label className="auth-v2-label">{t("auth.email")}</label>
            <input
              type="email"
              className="auth-v2-input"
              placeholder="you@example.com"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
          </div>

          <div className="auth-v2-field">
            <label className="auth-v2-label">{t("auth.password")}</label>
            <div className="auth-v2-pass-wrap">
              <input
                type={showPass ? "text" : "password"}
                className="auth-v2-input auth-v2-input--pass"
                placeholder={isRegister ? t("auth.password_hint") : "••••••••"}
                value={password}
                onChange={e => setPassword(e.target.value)}
                required
                minLength={isRegister ? 8 : 1}
                autoComplete={isRegister ? "new-password" : "current-password"}
              />
              <button type="button" className="auth-v2-pass-eye"
                onClick={() => setShowPass(v => !v)}
                aria-label={showPass ? "Скрыть пароль" : "Показать пароль"}>
                {showPass ? (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" /><line x1="1" y1="1" x2="23" y2="23" /></svg>
                ) : (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>
                )}
              </button>
            </div>
            {!isRegister && (
              <p className="auth-v2-forgot">
                Забыли пароль? Войдите кодом — через Telegram, почту или телефон выше.
              </p>
            )}
          </div>

          {/* Регистрация = ПОКУПАТЕЛЬ по умолчанию. Продавец — ТОЛЬКО по
              инвайт-коду (приходит магазину после заявки через /business).
              Тумблера роли больше нет: он вводил в заблуждение (сервер всё
              равно определял роль по наличию валидного кода). */}
          {isRegister && !showInvite && (
            <button
              type="button"
              className="auth-v2-seller-toggle"
              onClick={() => setShowInvite(true)}
            >
              Я продавец — у меня есть код приглашения
            </button>
          )}

          {isRegister && showInvite && (
            <div className="auth-v2-field">
              <label className="auth-v2-label">Код приглашения продавца</label>
              <div className="auth-v2-invite-wrap">
                <input
                  type="text"
                  className={`auth-v2-input auth-v2-invite-input ${inviteCode && (inviteValid === true ? "auth-v2-invite--ok" : inviteValid === false ? "auth-v2-invite--err" : "")}`}
                  placeholder="A3F7B2C1"
                  value={inviteCode}
                  onChange={e => { setInviteCode(e.target.value.toUpperCase()); setInviteValid(null); }}
                  maxLength={32}
                  autoComplete="off"
                  spellCheck={false}
                />
                {inviteCode.length >= 6 && (
                  <button
                    type="button"
                    className="auth-v2-invite-check"
                    onClick={async () => {
                      try {
                        const r = await fetch(`/api/auth/check-invite?code=${encodeURIComponent(inviteCode.trim())}`);
                        setInviteValid(r.ok);
                      } catch { setInviteValid(false); }
                    }}
                  >
                    Проверить
                  </button>
                )}
              </div>
              {inviteValid === true && <p className="auth-v2-invite-hint auth-v2-invite-hint--ok">Код действителен — кабинет продавца + пробный период</p>}
              {inviteValid === false && <p className="auth-v2-invite-hint auth-v2-invite-hint--err">Код недействителен или устарел</p>}
              <p className="auth-v2-invite-hint">Нет кода? Оставьте заявку на <Link to="/business">странице для бизнеса</Link> — пришлём персональный код.</p>
            </div>
          )}

          {error && (
            <div className="auth-v2-error">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
              {error}
            </div>
          )}

          {isRegister && (
            <label className="auth-v2-consent">
              <input
                type="checkbox"
                checked={consent}
                onChange={e => setConsent(e.target.checked)}
              />
              <span>
                {t("auth.consent")}{" "}
                <Link to="/legal/oferta" target="_blank">{t("auth.consent_oferta")}</Link>
                {" "}{t("auth.consent_and")}{" "}
                <Link to="/legal/privacy" target="_blank">{t("auth.consent_privacy")}</Link>
              </span>
            </label>
          )}

          <button type="submit" className="auth-v2-submit" disabled={loading || (isRegister && !consent)}>
            {loading ? (
              <span className="auth-v2-spinner" />
            ) : (
              isRegister ? t("auth.register_btn") : t("auth.login_btn")
            )}
          </button>
        </form>
        )}

        <p className="auth-v2-switch">
          {isRegister ? (
            <>{t("auth.have_account")} <Link to="/login">{t("auth.sign_in")}</Link></>
          ) : (
            <>{t("auth.no_account")} <Link to="/register">{t("auth.create_free")}</Link></>
          )}
        </p>
      </main>
    </div>
  );
}
