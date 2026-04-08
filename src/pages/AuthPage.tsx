import React, { useState } from "react";
import { useLocation, Link, useNavigate } from "react-router-dom";
import { login, register, isApiError } from "../lib/api";
import { useSession } from "../hooks/useSession";
import { Logo } from "../components/Logo";
import { MetaTags } from "../components/MetaTags";

export function AuthPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { setUser, refreshQuota } = useSession();
  const isRegister = location.pathname === "/register";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"user" | "seller">("user");
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Support redirect-back after auth guard: /login?from=/dashboard
  // Security: validate redirect path is same-origin (must start with / and not contain ://)
  const rawFrom = new URLSearchParams(location.search).get("from");
  const from = rawFrom && /^\/[^/]/.test(rawFrom) && !rawFrom.includes("://") ? rawFrom : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (isRegister && !consent) {
      setError("Необходимо принять условия использования и политику конфиденциальности");
      return;
    }
    setLoading(true);
    try {
      const user = isRegister
        ? await register(email, password, role)
        : await login(email, password);
      setUser(user);
      await refreshQuota();
      if (isRegister) {
        navigate("/onboarding");
      } else if (from) {
        navigate(from, { replace: true });
      } else {
        // Role-based redirect: sellers go to dashboard, buyers to catalog
        navigate(user.role === "seller" ? "/dashboard" : "/doors/entrance");
      }
    } catch (err: unknown) {
      const msg = isApiError(err) ? (err.body?.error as string | undefined) ?? err.message : (err instanceof Error ? err.message : "Ошибка");
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-v2-page">
      <MetaTags title={isRegister ? "Регистрация — ARdesign.by" : "Вход — ARdesign.by"} description="Войдите или зарегистрируйтесь в ARdesign.by" />
      {/* Back */}
      <Link to="/" className="auth-v2-back">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M15 18l-6-6 6-6" />
        </svg>
      </Link>

      <div className="auth-v2-card">
        {/* Logo */}
        <div className="auth-v2-logo"><Logo size={40} withText={true} /></div>

        {/* Title */}
        <h1 className="auth-v2-title">{isRegister ? "Создать аккаунт" : "Добро пожаловать"}</h1>
        <p className="auth-v2-sub">
          {isRegister ? "Начните работу с ARdesign.by бесплатно" : "Войдите в свой аккаунт"}
        </p>

        <form className="auth-v2-form" onSubmit={handleSubmit}>
          <div className="auth-v2-field">
            <label className="auth-v2-label">Email</label>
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
            <label className="auth-v2-label">Пароль</label>
            <input
              type="password"
              className="auth-v2-input"
              placeholder={isRegister ? "Минимум 6 символов" : "••••••••"}
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
              minLength={6}
              autoComplete={isRegister ? "new-password" : "current-password"}
            />
          </div>

          {isRegister && (
            <div className="auth-v2-field">
              <label className="auth-v2-label">Вы</label>
              <div className="auth-v2-role">
                <button
                  type="button"
                  className={`auth-v2-role-btn ${role === "user" ? "active" : ""}`}
                  onClick={() => setRole("user")}
                >
                  🏠 Покупатель
                </button>
                <button
                  type="button"
                  className={`auth-v2-role-btn ${role === "seller" ? "active" : ""}`}
                  onClick={() => setRole("seller")}
                >
                  🏪 Продавец
                </button>
              </div>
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
                Принимаю{" "}
                <Link to="/legal/oferta" target="_blank">публичную оферту</Link>
                {" "}и{" "}
                <Link to="/legal/privacy" target="_blank">политику конфиденциальности</Link>
              </span>
            </label>
          )}

          <button type="submit" className="auth-v2-submit" disabled={loading || (isRegister && !consent)}>
            {loading ? (
              <span className="auth-v2-spinner" />
            ) : (
              isRegister ? "Создать аккаунт" : "Войти"
            )}
          </button>
        </form>

        <p className="auth-v2-switch">
          {isRegister ? (
            <>Уже есть аккаунт? <Link to="/login">Войти</Link></>
          ) : (
            <>Нет аккаунта? <Link to="/register">Создать бесплатно</Link></>
          )}
        </p>
      </div>
    </div>
  );
}
