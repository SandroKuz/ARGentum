import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useSession } from "../hooks/useSession";
import { useAuthGuard } from "../hooks/useAuthGuard";
import { useTheme, type Theme } from "../hooks/useTheme";
import { toast } from "../hooks/useToast";
import { MetaTags } from "../components/MetaTags";
import { apiFetch, deleteAccount } from "../lib/api";

const THEME_LABELS: Record<Theme, string> = {
  light:  "Светлая",
  dark:   "Тёмная",
  system: "Системная",
};

export function SettingsPage() {
  useAuthGuard();
  const { user, logout } = useSession();
  const { theme, setTheme } = useTheme();
  const navigate = useNavigate();
  const [apiKeyVisible, setApiKeyVisible] = useState(false);
  const [copied, setCopied] = useState(false);
  const [apiKey, setApiKey] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [becomingSeller, setBecomingSeller] = useState(false);

  useEffect(() => {
    apiFetch<{ api_key: string }>("/api/seller/api-key")
      .then(d => setApiKey(d.api_key))
      .catch(() => {/* not a seller */});
  }, []);

  const handleDeleteAccount = async () => {
    setDeleting(true);
    try {
      await deleteAccount();
      logout();
      navigate("/", { replace: true });
      toast.success("Аккаунт удалён", "✓");
    } catch {
      toast.error("Не удалось удалить аккаунт. Попробуйте позже.");
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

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

        {/* Become seller */}
        {user?.role === "user" && (
          <div className="settings-section">
            <p className="settings-section-label">Продаёте двери?</p>
            <div className="settings-card">
              <div className="settings-row" style={{ alignItems: "flex-start", gap: 12 }}>
                <div className="settings-row-icon" style={{ background: "rgba(52,199,89,.12)", color: "#34c759" }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                    <polyline points="9 22 9 12 15 12 15 22" />
                  </svg>
                </div>
                <div style={{ flex: 1 }}>
                  <p className="settings-row-label">Стать продавцом</p>
                  <p className="settings-row-value">Добавляйте товары, получайте AR аналитику, делитесь ссылками</p>
                  <button
                    className="btn-primary"
                    style={{ marginTop: 12, height: 36, fontSize: 13 }}
                    disabled={becomingSeller}
                    onClick={async () => {
                      setBecomingSeller(true);
                      try {
                        await apiFetch("/api/auth/become-seller", { method: "POST" });
                        toast.success("Теперь вы продавец! Перезайдите в аккаунт.", "🏪");
                        setTimeout(() => { logout(); navigate("/login"); }, 2000);
                      } catch {
                        toast.error("Ошибка. Попробуйте позже.");
                        setBecomingSeller(false);
                      }
                    }}
                  >
                    {becomingSeller ? "Активация..." : "Активировать аккаунт продавца"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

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

            <div className="settings-divider" />

            {!confirmDelete ? (
              <button
                className="settings-row settings-row-action settings-danger-row"
                onClick={() => setConfirmDelete(true)}
              >
                <div className="settings-row-icon" style={{ background: "rgba(255,59,48,.08)", color: "#ff3b30" }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                    <path d="M10 11v6M14 11v6" /><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                  </svg>
                </div>
                <div className="settings-row-info">
                  <p className="settings-row-label" style={{ color: "#ff3b30" }}>Удалить аккаунт</p>
                  <p className="settings-row-value">Все данные будут удалены навсегда</p>
                </div>
              </button>
            ) : (
              <div style={{ padding: "14px 16px" }}>
                <p style={{ fontSize: 13, color: "#ff3b30", fontWeight: 600, marginBottom: 6 }}>
                  Удалить аккаунт навсегда?
                </p>
                <p style={{ fontSize: 12, color: "var(--color-sub)", marginBottom: 12, lineHeight: 1.5 }}>
                  Ваши данные, история просмотров и настройки будут удалены. Это действие нельзя отменить.
                </p>
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    className="settings-delete-confirm-btn"
                    onClick={handleDeleteAccount}
                    disabled={deleting}
                  >
                    {deleting ? "Удаление..." : "Да, удалить"}
                  </button>
                  <button
                    className="settings-delete-cancel-btn"
                    onClick={() => setConfirmDelete(false)}
                    disabled={deleting}
                  >
                    Отмена
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
