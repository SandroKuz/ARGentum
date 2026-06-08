/**
 * CookieBanner — соответствует Закону РБ № 99-З «О защите персональных данных».
 *
 * Требования:
 * - Три опции: принять все / отклонить все / настроить (ст. 5 Закона 99-З)
 * - Не предзаполненные чекбоксы (тёмные паттерны запрещены)
 * - Максимум 2 всплывающих уведомления при первом визите
 * - Простое использование сайта НЕ является согласием
 */
import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { initMetrica } from "../lib/metrica";

const CONSENT_KEY = "ardesign_cookie_consent";

export interface CookieConsent {
  necessary: true;          // всегда true — сессия, безопасность
  analytics: boolean;       // анонимная статистика (CF Analytics)
  marketing: boolean;       // ретаргетинг (пока не используется)
  timestamp: number;
}

export function getConsent(): CookieConsent | null {
  try {
    const raw = localStorage.getItem(CONSENT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

/** Activate trackers permitted by the granted consent. */
function applyConsent(c: CookieConsent) {
  if (c.analytics) initMetrica();
  // marketing trackers — none yet
}

function saveConsent(analytics: boolean, marketing: boolean) {
  const consent: CookieConsent = {
    necessary: true,
    analytics,
    marketing,
    timestamp: Date.now(),
  };
  localStorage.setItem(CONSENT_KEY, JSON.stringify(consent));
  applyConsent(consent);
  return consent;
}

export function CookieBanner() {
  const [visible, setVisible] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);

  useEffect(() => {
    // Показываем только если ещё нет сохранённого решения
    if (!getConsent()) {
      // Небольшая задержка чтоб не прерывать первое впечатление
      const t = setTimeout(() => setVisible(true), 800);
      return () => clearTimeout(t);
    }
  }, []);

  if (!visible) return null;

  const acceptAll = () => {
    saveConsent(true, true);
    setVisible(false);
  };

  const rejectAll = () => {
    saveConsent(false, false);
    setVisible(false);
  };

  const saveCustom = () => {
    saveConsent(analytics, marketing);
    setVisible(false);
  };

  return (
    <div className="cookie-banner" role="dialog" aria-label="Настройки cookie" aria-live="polite">
      <div className="cookie-banner-inner">
        <div className="cookie-banner-text">
          <p className="cookie-banner-title">Мы используем файлы cookie</p>
          <p className="cookie-banner-desc">
            Необходимые cookie обеспечивают работу сайта. Дополнительные — только с вашего согласия.{" "}
            <Link to="/legal/cookies" target="_blank" className="cookie-banner-link">
              Политика cookie
            </Link>{" · "}
            <Link to="/legal/privacy" target="_blank" className="cookie-banner-link">
              Политика ПД
            </Link>
          </p>
        </div>

        {expanded && (
          <div className="cookie-banner-settings">
            <label className="cookie-option">
              <input type="checkbox" checked disabled readOnly />
              <span>
                <strong>Необходимые</strong>
                <small>Сессия, безопасность, авторизация — всегда включены</small>
              </span>
            </label>
            <label className="cookie-option">
              <input
                type="checkbox"
                checked={analytics}
                onChange={e => setAnalytics(e.target.checked)}
              />
              <span>
                <strong>Аналитика</strong>
                <small>Анонимная статистика просмотров (Cloudflare Analytics)</small>
              </span>
            </label>
            <label className="cookie-option">
              <input
                type="checkbox"
                checked={marketing}
                onChange={e => setMarketing(e.target.checked)}
              />
              <span>
                <strong>Маркетинг</strong>
                <small>Персонализированные предложения (не используется пока)</small>
              </span>
            </label>
          </div>
        )}

        <div className="cookie-banner-actions">
          {expanded ? (
            <button className="cookie-btn cookie-btn-primary" onClick={saveCustom}>
              Сохранить выбор
            </button>
          ) : (
            <>
              <button className="cookie-btn cookie-btn-primary" onClick={acceptAll}>
                Принять все
              </button>
              <button className="cookie-btn cookie-btn-secondary" onClick={rejectAll}>
                Отклонить
              </button>
              <button className="cookie-btn cookie-btn-ghost" onClick={() => setExpanded(true)}>
                Настроить
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
