import { useState, useEffect, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useSession } from "../hooks/useSession";
import { useAuthGuard } from "../hooks/useAuthGuard";
import { useTheme } from "../hooks/useTheme";
import { useLocale } from "../hooks/useLocale";
import { toast } from "../hooks/useToast";
import { MetaTags } from "../components/MetaTags";
import { userDisplayName } from "../types";
import { LanguageSwitcher } from "../components/LanguageSwitcher";
import { apiFetch, deleteAccount, changePassword, isApiError } from "../lib/api";

// ── Push notification helpers ─────────────────────────────────────────────
const PUSH_SUPPORTED = "serviceWorker" in navigator && "PushManager" in window;

async function getVapidKey(): Promise<string> {
  const data = await apiFetch<{ key: string }>("/api/push/vapid-public-key");
  return data.key;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  return Uint8Array.from([...rawData].map(c => c.charCodeAt(0)));
}

async function subscribeToPush(): Promise<PushSubscription | null> {
  if (!PUSH_SUPPORTED) return null;
  const reg = await navigator.serviceWorker.ready;
  const key = await getVapidKey();
  return reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(key),
  });
}

async function getCurrentPushSub(): Promise<PushSubscription | null> {
  if (!PUSH_SUPPORTED) return null;
  const reg = await navigator.serviceWorker.getRegistration("/");
  if (!reg) return null;
  return reg.pushManager.getSubscription();
}

export function SettingsPage() {
  useAuthGuard();
  const { user, quota, logout } = useSession();
  // useTheme() вызываем ради side-effect (применяет сохранённую/системную
  // тему). Переключатель темы убран из UI по запросу — system-default остаётся.
  useTheme();
  const { t } = useLocale();
  const isTelegramAccount = !!user?.email?.endsWith("@telegram.local");
  const navigate = useNavigate();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showPwForm, setShowPwForm] = useState(false);
  const [curPw, setCurPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [pwBusy, setPwBusy] = useState(false);

  // Push notifications state
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushLoading, setPushLoading] = useState(false);

  useEffect(() => {
    // Check current push subscription status
    getCurrentPushSub().then(sub => setPushEnabled(!!sub)).catch(() => {});
  }, []);

  const handleTogglePush = useCallback(async () => {
    if (!PUSH_SUPPORTED) {
      toast.error("Push-уведомления не поддерживаются в этом браузере");
      return;
    }
    setPushLoading(true);
    try {
      const existing = await getCurrentPushSub();
      if (existing) {
        // Unsubscribe
        await apiFetch("/api/push/subscribe", {
          method: "DELETE",
          body: JSON.stringify({ endpoint: existing.endpoint }),
        });
        await existing.unsubscribe();
        setPushEnabled(false);
        toast.success("Уведомления отключены");
      } else {
        // Subscribe — request permission first
        const perm = await Notification.requestPermission();
        if (perm !== "granted") {
          toast.error("Разрешение на уведомления отклонено");
          return;
        }
        const sub = await subscribeToPush();
        if (!sub) return;
        const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
        await apiFetch("/api/push/subscribe", {
          method: "POST",
          body: JSON.stringify({ endpoint: json.endpoint, keys: json.keys }),
        });
        setPushEnabled(true);
        toast.success("Уведомления включены!");
      }
    } catch (e) {
      // Показываем РЕАЛЬНУЮ причину (раньше глоталось → невозможно
      // диагностировать). Частые причины: VAPID-ключи не настроены на
      // сервере (500 от /push/subscribe), service worker не зарегистрирован,
      // или браузер блокирует push на http (нужен https — у нас есть).
      const msg = (e as Error).message || "неизвестная ошибка";
      toast.error(`Push: ${msg.slice(0, 80)}`);
      console.error("[push] toggle failed:", e);
    } finally {
      setPushLoading(false);
    }
  }, []);

  const handleDeleteAccount = async () => {
    setDeleting(true);
    try {
      await deleteAccount();
      logout();
      navigate("/", { replace: true });
      toast.success("Аккаунт удалён");
    } catch {
      toast.error("Не удалось удалить аккаунт. Попробуйте позже.");
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  return (
    <div className="page settings-page sr sr-cab">
      <MetaTags title="Настройки — ARdesign" description="Управляйте профилем, темой и параметрами аккаунта" />
      <header className="page-header">
        <Link to={user?.role === "user" ? "/me" : "/dashboard"} className="back-btn" aria-label="Назад">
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
                {isTelegramAccount ? (
                  <>
                    <p className="settings-row-label">Аккаунт Telegram</p>
                    <p className="settings-row-value">
                      {userDisplayName(user)}
                      {user?.telegram_username ? ` · @${user.telegram_username}` : ""}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="settings-row-label">Email</p>
                    <p className="settings-row-value">{user?.email ?? "—"}</p>
                  </>
                )}
              </div>
            </div>

            {/* «Сменить пароль» — только для accounts с паролем. У Telegram-
                логина пароля нет (PASSWORDLESS_HASH sentinel), показывать
                этот пункт = вводить в заблуждение. */}
            {!isTelegramAccount && (
              <>
                <div className="settings-divider" />
                <div className="settings-row settings-row-action" onClick={() => setShowPwForm(v => !v)} style={{ cursor: "pointer" }}>
                  <div className="settings-row-icon" style={{ background: "rgba(52,199,89,.12)", color: "#34c759" }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" />
                    </svg>
                  </div>
                  <div className="settings-row-info">
                    <p className="settings-row-label">Сменить пароль</p>
                  </div>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "#aeaeb2", transform: showPwForm ? "rotate(90deg)" : "none", transition: "transform .15s" }}>
                    <path d="M9 18l6-6-6-6" />
                  </svg>
                </div>
                {showPwForm && (
                  <div className="settings-pw-form">
                    <input className="input" type="password" placeholder="Текущий пароль (если есть)" value={curPw} onChange={e => setCurPw(e.target.value)} autoComplete="current-password" />
                    <input className="input" type="password" placeholder="Новый пароль (мин. 6)" value={newPw} onChange={e => setNewPw(e.target.value)} autoComplete="new-password" />
                    <button className="bil-extend-btn" disabled={pwBusy || newPw.length < 6} onClick={async () => {
                      setPwBusy(true);
                      try {
                        await changePassword(newPw, curPw || undefined);
                        toast.success("Пароль изменён");
                        setShowPwForm(false); setCurPw(""); setNewPw("");
                      } catch (e) {
                        toast.error(isApiError(e) ? (e.body?.error as string) || e.message : "Не удалось сменить пароль");
                      } finally { setPwBusy(false); }
                    }}>{pwBusy ? "…" : "Сохранить пароль"}</button>
                  </div>
                )}
              </>
            )}

            <div className="settings-divider" />

            <div className="settings-row settings-row-action">
              <div className="settings-row-icon" style={{ background: "rgba(175,82,222,.12)", color: "#af52de" }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="1" y="4" width="22" height="16" rx="2" /><line x1="1" y1="10" x2="23" y2="10" />
                </svg>
              </div>
              <div className="settings-row-info" style={{ minWidth: 0, flex: 1 }}>
                <p className="settings-row-label">Тариф</p>
                <p className="settings-row-value">{user?.plan === "pro" ? "Pro" : "Free"}</p>
              </div>
              <Link to="/billing" style={{ color: "#ff8a7e", fontSize: 13, fontWeight: 700, flexShrink: 0, whiteSpace: "nowrap", marginLeft: "auto" }}>
                Изменить
              </Link>
            </div>
          </div>
        </div>

        {/* Мои примерки — счётчик для покупателя. «Стать продавцом» убран:
            аккаунт продавца выдаётся ТОЛЬКО по заявке (/business), не кнопкой. */}
        {user?.role === "user" && (
          <div className="settings-section">
            <p className="settings-section-label">Мои примерки</p>
            <div className="settings-card">
              <div className="settings-tryon">
                <div className="settings-tryon-item">
                  <span className="settings-tryon-num">{quota?.used ?? 0}</span>
                  <span className="settings-tryon-lbl">Примерок сделано</span>
                </div>
                <div className="settings-tryon-sep" aria-hidden />
                <div className="settings-tryon-item">
                  <span className="settings-tryon-num">
                    {quota?.plan === "pro" || quota?.remaining === null ? "∞" : (quota?.remaining ?? 3)}
                  </span>
                  <span className="settings-tryon-lbl">
                    {quota?.plan === "pro" ? "Безлимит (Pro)" : "Осталось бесплатно"}
                  </span>
                </div>
              </div>
              {quota?.plan !== "pro" && (
                <Link to="/billing" className="settings-tryon-cta">
                  Хочу больше примерок
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 5l7 7-7 7" /></svg>
                </Link>
              )}
            </div>
          </div>
        )}

        {/* API-ключ убран из UI по решению founder — выдаётся по запросу
            (admin@ardesign.by) до публичного SDK-релиза. Endpoint
            /api/seller/api-key остаётся рабочим. */}

        {/* Push Notifications */}
        <div className="settings-section">
          <p className="settings-section-label">Уведомления</p>
          <div className="settings-card">
            <div className="settings-row">
              <div className="settings-row-icon" style={{ background: pushEnabled ? "rgba(52,199,89,.12)" : "rgba(0,0,0,.06)", color: pushEnabled ? "#34c759" : "var(--text-2,#6e6e73)" }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0" />
                </svg>
              </div>
              <div className="settings-row-info">
                <p className="settings-row-label">Push-уведомления</p>
                <p className="settings-row-value">
                  {!PUSH_SUPPORTED ? "Не поддерживаются в этом браузере" :
                   pushEnabled ? "Включены — нажмите чтобы отключить" : "Новые товары, AR просмотры и акции"}
                </p>
              </div>
              <button
                className={`settings-toggle ${pushEnabled ? "on" : ""} ${pushLoading ? "loading" : ""}`}
                onClick={handleTogglePush}
                disabled={pushLoading || !PUSH_SUPPORTED}
                aria-label="Toggle push notifications"
                style={{ flexShrink: 0 }}
              />
            </div>
          </div>
        </div>

        {/* Language — hidden for BY launch, RU only */}
        {false && (
        <div className="settings-section">
          <p className="settings-section-label">{t("settings.language")}</p>
          <div className="settings-card">
            <div className="settings-row" style={{ justifyContent: "space-between" }}>
              <div className="settings-row-icon" style={{ background: "rgba(0,113,227,.12)", color: "#0071e3" }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" /><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                </svg>
              </div>
              <div className="settings-row-info" style={{ flex: 1 }}>
                <p className="settings-row-label">{t("settings.language")}</p>
              </div>
              <LanguageSwitcher />
            </div>
          </div>
        </div>
        )}

        {/* Privacy / 99-З: revoke cookie consent any time */}
        <div className="settings-section">
          <p className="settings-section-label">Конфиденциальность</p>
          <div className="settings-card">
            <button
              className="settings-row settings-row-action"
              onClick={() => {
                localStorage.removeItem("ardesign_cookie_consent");
                location.reload();
              }}
            >
              <div className="settings-row-icon" style={{ background: "rgba(255,149,0,.12)", color: "#ff9500" }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 2a10 10 0 1 0 10 10c0-1.5-.3-3-1-4.3M14 2c-1 1-1 2 0 3s1 2 0 3-2 1-3 0M9 11v.01M15 14v.01M11 17v.01"/>
                </svg>
              </div>
              <div className="settings-row-info">
                <p className="settings-row-label">Cookie и трекеры</p>
                <p className="settings-row-value">Сбросить и выбрать заново</p>
              </div>
            </button>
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

            {/* Скачать данные — право на портируемость (Закон РБ №99-З, ст. 10) */}
            <a
              href="/api/auth/export"
              download
              className="settings-row settings-row-action"
              style={{ textDecoration: "none", display: "flex", alignItems: "center" }}
            >
              <div className="settings-row-icon" style={{ background: "rgba(0,113,227,.08)", color: "#0071e3" }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="7 10 12 15 17 10" />
                  <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
              </div>
              <div className="settings-row-info">
                <p className="settings-row-label">Скачать мои данные</p>
                <p className="settings-row-value">JSON-файл со всеми вашими данными (Закон №99-З)</p>
              </div>
            </a>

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
