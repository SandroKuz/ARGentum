import { Link } from "react-router-dom";
import { useSession } from "../hooks/useSession";

export function QuotaBanner() {
  const { quota } = useSession();

  if (!quota || quota.plan === "pro" || quota.limit === null) return null;

  const remaining = quota.remaining ?? 0;
  const pct = Math.min(100, (quota.used / quota.limit) * 100);
  const isLow = remaining <= 2;
  const isEmpty = remaining === 0;

  return (
    <div className={`quota-banner ${isLow ? "quota-banner-low" : ""}`}>
      {/* Scarcity label */}
      <div className="quota-top-row">
        <span className="quota-text">
          {isEmpty
            ? "Лимит исчерпан"
            : isLow
            ? `⚠️ Осталось ${remaining} из ${quota.limit} примерок`
            : `Использовано: ${quota.used} из ${quota.limit}`}
        </span>
        {isLow && (
          <Link to="/billing" className="quota-upgrade-link">
            Расширить →
          </Link>
        )}
      </div>

      {/* Progress bar */}
      <div className="quota-bar">
        <div
          className={`quota-fill ${isEmpty ? "quota-fill-empty" : isLow ? "quota-fill-low" : ""}`}
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* CTA when empty */}
      {isEmpty && (
        <Link to="/billing" className="quota-cta-btn">
          Оформить Pro — безлимит
        </Link>
      )}

      {/* Scarcity hint */}
      {isLow && !isEmpty && (
        <p className="quota-scarcity">
          Демо-режим заканчивается. Pro — безлимит за 15 BYN/мес
        </p>
      )}
    </div>
  );
}
