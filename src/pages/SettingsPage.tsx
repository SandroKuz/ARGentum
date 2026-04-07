import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useSession } from "../hooks/useSession";
import { useAuthGuard } from "../hooks/useAuthGuard";
import { useTheme, type Theme } from "../hooks/useTheme";
import { toast } from "../hooks/useToast";
import { MetaTags } from "../components/MetaTags";
import { apiFetch } from "../lib/api";

const THEME_LABELS: Record<Theme, string> = {
  light:  "Светлая",
  dark:   "Тёмная",
  system: "Системная",
};

export function SettingsPage() {
  useAuthGuard();
  const { user, logout } = useSession();
  const { theme, setTheme } = useTheme();
  const [apiKeyVisible, setApiKeyVisible] = useState(false);
  const [copied, setCopied] = useState(false);
  const [apiKey, setApiKey] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ api_key: string }>("/api/seller/api-key")
      .then(d => setApiKey(d.api_key))
      .catch(() => {/* not a seller */});
  }, []);

  const copyApiKey = async () => {
    if (!apiKey) return;
    await navigator.clipboard.writeText(apiKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    toast.success("API ключ скопирован", "🔑");
  };

  return (
    <div className="page settings-page">
      <MetaTags title="Настройки — ARdesign.by" description="Управляйте профилем, темой и параметрами аккаунта" />
      <header className="page-header">
        <Link to="/dashboard" className="back-btn" aria-label="Назад">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <h1 className="page-title">Настройки</h1>
        <div style={{ width: 44 }} />
      </header>

      <main className="page-body settings-body">
        {/* Profile */}
        <div className="settings-section">
          <p className="settings-section-label">Аккаунт</p>
          <div className="settings-card">
            <div className="settings-row">
              <div className="settings-row-icon" style={{ background: "rgba(0,113,227,.12)", color: "#0071e3" }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
              </div>
              <div className="settings-row-info">
                <p className="settings-row-label">Email</p>
                <p className="settings-row-value">{user?.email ?? "—"}</p>
              </div>
            </div>

            <div className="settings-divider" />

            <div className="settings-row settings-row-action">
              <div className="settings-row-icon" style={{ background: "rgba(52,199,89,.12)", color: "#34c759" }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
              </div>
              <div className="settings-row-info">
                <p className="settings-row-label">Сменить пароль</p>
              </div>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "#aeaeb2" }}>
                <path d="M9 18l6-6-6-6" />
              </svg>
            </div>

            <div className="settings-divider" />

            <div className="settings-row settings-row-action">
              <div className="settings-row-icon" style={{ background: "rgba(175,82,222,.12)", color: "#af52de" }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="1" y="4" width="22" height="16" rx="2" /><line x1="1" y1="10" x2="23" y2="10" />
                </svg>
              </div>
              <div className="settings-row-info">
                <p className="settings-row-label">Тариф</p>
                <p className="settings-row-value">{user?.plan === "pro" ? "Pro" : "Free"}</p>
              </div>
              <Link to="/billing" style={{ color: "#0071e3", fontSize: 13, fontWeight: 600 }}>
                Изменить
              </Link>
            </div>
          </div>
        </div>

        {/* API Key */}
        {user?.role === "seller" && (
          <div className="settings-section">
            <p className="settings-section-label">Для разработчиков</p>
            <div className="settings-card">
              <div className="settings-api-row">
                <div className="settings-api-top">
                  <p className="settings-row-label">API ключ</p>
                  <div className="settings-api-actions">
                    <button className="settings-api-btn" onClick={() => setApiKeyVisible(v => !v)}>
                      {apiKeyVisible ? "Скрыть" : "Показать"}
                    </button>
                    <button className="settings-api-btn" onClick={copyApiKey}>
                      {copied ? "✓ Скопировано" : "Копировать"}
                    </button>
                  </div>
                </div>
                <div className="settings-api-value">
                  {apiKeyVisible ? (apiKey ?? "Загрузка...") : "dsar_live_" + "•".repeat(16)}
                </div>
                <p className="settings-api-hint">
                  Используйте этот ключ для интеграции AR просмотра на своём сайте
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Appearance — Dark Mode */}
        <div className="settings-section">
          <p className="settings-section-label">Внешний вид</p>
          <div className="settings-card">
            <div className="settings-row">
              <div className="settings-row-icon" style={{ background: "rgba(0,113,227,.12)", color: "#0071e3" }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
              </div>
              <div className="settings-row-info">
                <p className="settings-row-label">Тема оформления</p>
                <p className="settings-row-value">{THEME_LABELS[theme]}</p>
              </div>
            </div>
            <div className="settings-divider" />
            <div className="theme-switcher">
              {(["light", "dark", "system"] as Theme[]).map(t => (
                <button
                  key={t}
                  className={`theme-option ${theme === t ? "active" : ""}`}
                  onClick={() => { setTheme(t); toast.info(`Тема: ${THEME_LABELS[t]}`, "🎨"); }}
                >
                  {t === "light" ? "☀️" : t === "dark" ? "🌙" : "⚙️"}
                  <span>{THEME_LABELS[t]}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Notifications */}
        <div className="settings-section">
          <p className="settings-section-label">Уведомления</p>
          <div className="settings-card">
            {[
              { label: "AR активность", sub: "Когда просматривают ваши двери", on: true },
              { label: "Еженедельный отчёт", sub: "По пятницам на email", on: true },
              { label: "Акции и новинки", sub: "Маркетинговые рассылки", on: false },
            ].map((n, i) => (
              <div key={i}>
                {i > 0 && <div className="settings-divider" />}
                <div className="settings-row">
                  <div className="settings-row-info">
                    <p className="settings-row-label">{n.label}</p>
                    <p className="settings-row-value">{n.sub}</p>
                  </div>
                  <div className={`settings-toggle ${n.on ? "on" : ""}`} />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Danger zone */}
        <div className="settings-section">
          <div className="settings-card">
            <button className="settings-row settings-row-action settings-danger-row" onClick={logout}>
              <div className="settings-row-icon" style={{ background: "rgba(255,59,48,.12)", color: "#ff3b30" }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
                </svg>
              </div>
              <div className="settings-row-info">
                <p className="settings-row-label" style={{ color: "#ff3b30" }}>Выйти из аккаунта</p>
              </div>
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
