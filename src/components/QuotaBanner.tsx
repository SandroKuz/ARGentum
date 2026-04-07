import { Link } from "react-router-dom";
import { useSession } from "../hooks/useSession";
import { getDemoRemaining, getDemoUsed } from "../hooks/useDemoQuota";

const DEMO_LIMIT = 3;

export function QuotaBanner() {
  const { quota, user } = useSession();

  // Authenticated users: server quota
  if (quota) {
    if (quota.plan === "pro" || quota.limit === null) return null;
    const remaining = quota.remaining ?? 0;
    const pct = Math.min(100, (quota.used / quota.limit) * 100);
    const isLow = remaining <= 2;
    const isEmpty = remaining === 0;
    return (
      <div className={`quota-banner ${isLow ? "quota-banner-low" : ""}`}>
        <div className="quota-top-row">
          <span className="quota-text">
            {isEmpty
              ? "Лимит исчерпан"
              : isLow
              ? `⚠️ Осталось ${remaining} из ${quota.limit} примерок`
              : `Использовано: ${quota.used} из ${quota.limit}`}
          </span>
          {isLow && <Link to="/billing" className="quota-upgrade-link">Расширить →</Link>}
        </div>
        <div className="quota-bar">
          <div className={`quota-fill ${isEmpty ? "quota-fill-empty" : isLow ? "quota-fill-low" : ""}`} style={{ width: `${pct}%` }} />
        </div>
        {isEmpty && <Link to="/billing" className="quota-cta-btn">Оформить Pro — безлимит</Link>}
        {isLow && !isEmpty && <p className="quota-scarcity">Демо-режим заканчивается. Pro — безлимит за 15 BYN/мес</p>}
      </div>
    );
  }

  // Unauthenticated: local demo quota
  if (user) return null; // logged in but quota not loaded yet — don't flash
  const demoUsed = getDemoUsed();
  if (demoUsed === 0) return null; // haven't used any demo views yet — don't clutter

  const remaining = getDemoRemaining();
  const pct = Math.min(100, (demoUsed / DEMO_LIMIT) * 100);
  const isLow = remaining <= 1;
  const isEmpty = remaining === 0;

  return (
    <div className={`quota-banner ${isLow ? "quota-banner-low" : ""}`}>
      <div className="quota-top-row">
        <span className="quota-text">
          {isEmpty
            ? "🔒 Бесплатные примерки закончились"
            : isLow
            ? `⚠️ Осталась ${remaining} примерка из ${DEMO_LIMIT} бесплатных`
            : `Использовано: ${demoUsed} из ${DEMO_LIMIT} бесплатных`}
        </span>
        {isLow && <Link to="/register" className="quota-upgrade-link">Войти →</Link>}
      </div>
      <div className="quota-bar">
        <div className={`quota-fill ${isEmpty ? "quota-fill-empty" : isLow ? "quota-fill-low" : ""}`} style={{ width: `${pct}%` }} />
      </div>
      {isEmpty && (
        <Link to="/register" className="quota-cta-btn">
          Зарегистрируйтесь — бесплатно и безлимитно
        </Link>
      )}
      {isLow && !isEmpty && (
        <p className="quota-scarcity">Зарегистрируйтесь бесплатно — и смотрите без ограничений</p>
      )}
    </div>
  );
}
