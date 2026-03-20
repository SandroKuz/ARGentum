import React, { useState } from "react";
import { useLocation, Link, useNavigate } from "react-router-dom";
import { login, register } from "../lib/api";
import { useSession } from "../hooks/useSession";

export function AuthPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { setUser, refreshQuota } = useSession();
  const isRegister = location.pathname === "/register";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"user" | "seller">("user");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const user = isRegister
        ? await register(email, password, role)
        : await login(email, password);
      setUser(user);
      await refreshQuota();
      navigate("/");
    } catch (err: any) {
      setError(err.body?.error || err.message || "Ошибка");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page auth-page">
      <header className="page-header">
        <Link to="/" className="back-btn" aria-label="Назад">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <h1 className="page-title">{isRegister ? "Регистрация" : "Вход"}</h1>
        <div style={{ width: 40 }} />
      </header>

      <main className="auth-body">
        <form className="auth-form" onSubmit={handleSubmit}>
          <input
            type="email"
            placeholder="Email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            className="input"
            required
            autoComplete="email"
          />
          <input
            type="password"
            placeholder="Пароль (мин. 6 символов)"
            value={password}
            onChange={e => setPassword(e.target.value)}
            className="input"
            required
            minLength={6}
            autoComplete={isRegister ? "new-password" : "current-password"}
          />

          {isRegister && (
            <div className="role-toggle">
              <button
                type="button"
                className={`role-btn ${role === "user" ? "active" : ""}`}
                onClick={() => setRole("user")}
              >
                Покупатель
              </button>
              <button
                type="button"
                className={`role-btn ${role === "seller" ? "active" : ""}`}
                onClick={() => setRole("seller")}
              >
                Продавец
              </button>
            </div>
          )}

          {error && <p className="auth-error">{error}</p>}

          <button type="submit" className="submit-btn" disabled={loading}>
            {loading ? "Загрузка..." : isRegister ? "Создать аккаунт" : "Войти"}
          </button>
        </form>

        <p className="auth-switch">
          {isRegister ? (
            <>Уже есть аккаунт? <Link to="/login">Войти</Link></>
          ) : (
            <>Нет аккаунта? <Link to="/register">Создать</Link></>
          )}
        </p>
      </main>
    </div>
  );
}
