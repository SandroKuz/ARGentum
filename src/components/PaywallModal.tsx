import { useState } from "react";
import { Link } from "react-router-dom";
import { useSession } from "../hooks/useSession";
import { toast } from "../hooks/useToast";
import { apiFetch, buyCredits } from "../lib/api";
import { metrica } from "../lib/metrica";
import { CREDIT_PACKS, PRO_PLAN, FREE_VIEWS } from "../lib/pricing";

/**
 * PaywallModal — премиальная витрина тарифов (Stripe/Linear-grade).
 *
 * Три уровня: Бесплатно (3 примерки) · Пакет 15 примерок · PRO безлимит.
 * Цены берутся из единого src/lib/pricing.ts (тот же источник, что у бэкенда),
 * поэтому витрина и сумма заказа не разъезжаются.
 *
 * Пока BePaid не подключён, бэкенд возвращает { demo: true } — показываем
 * дружелюбный тост «скоро» вместо редиректа. UI готов, оплату включит env.
 */
export function PaywallModal({ onClose }: { onClose: () => void }) {
  const { user } = useSession();
  const [busy, setBusy] = useState<string | null>(null); // id текущей покупки

  const requireLogin = () => {
    onClose();
    window.location.href = "/login?from=" + encodeURIComponent(window.location.pathname);
  };

  const buyPack = async (packId: string) => {
    if (!user) return requireLogin();
    setBusy(packId);
    try {
      const data = await buyCredits(packId, user.email);
      if (data.demo) {
        toast.info(data.message ?? "Оплата скоро будет доступна. Напишите: admin@ardesign.by", "📧");
        onClose();
      } else {
        metrica.paymentInitiated();
        window.location.href = data.checkout_url;
      }
    } catch {
      toast.error("Ошибка соединения. Попробуйте позже или напишите admin@ardesign.by");
    } finally { setBusy(null); }
  };

  const buyPro = async () => {
    if (!user) return requireLogin();
    setBusy("pro");
    try {
      const data = await apiFetch<{ checkout_url: string; demo?: boolean; message?: string }>(
        "/api/payments/create",
        { method: "POST", body: JSON.stringify({ email: user.email }) },
      );
      if (data.demo) {
        toast.info(data.message ?? "Подписка PRO скоро будет доступна. Напишите: admin@ardesign.by", "📧");
        onClose();
      } else {
        metrica.paymentInitiated();
        window.location.href = data.checkout_url;
      }
    } catch {
      toast.error("Ошибка соединения. Попробуйте позже или напишите admin@ardesign.by");
    } finally { setBusy(null); }
  };

  const credits = user?.ar_credits ?? 0;

  return (
    <div className="modal-overlay pw-overlay" onClick={onClose}>
      <div className="pw-modal" onClick={e => e.stopPropagation()}>
        <button className="pw-close" onClick={onClose} aria-label="Закрыть">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
        </button>

        <header className="pw-head">
          <p className="pw-eyebrow">Примерки закончились</p>
          <h2 className="pw-title">Продолжай примерять</h2>
          <p className="pw-sub">
            {credits > 0
              ? `Осталось ${credits} примерок. Пополни пакет или открой безлимит.`
              : "Первые 3 примерки бесплатны. Выбери, как продолжить."}
          </p>
        </header>

        <div className="pw-tiers">
          {/* Бесплатный — индикатор текущего состояния */}
          <div className="pw-tier pw-tier--free">
            <p className="pw-tier-name">Бесплатно</p>
            <p className="pw-tier-price">{FREE_VIEWS}<span className="pw-tier-unit"> примерки</span></p>
            <p className="pw-tier-note">Уже использовано</p>
          </div>

          {/* Пакеты примерок */}
          {CREDIT_PACKS.map(pack => (
            <div key={pack.id} className="pw-tier pw-tier--pack">
              {pack.badge && <span className="pw-badge">{pack.badge}</span>}
              <p className="pw-tier-name">{pack.label}</p>
              <p className="pw-tier-price">{pack.priceByn}<span className="pw-tier-unit"> BYN</span></p>
              <p className="pw-tier-note">{pack.sub} · {pack.views} примерок</p>
              <button className="pw-tier-cta" onClick={() => buyPack(pack.id)} disabled={busy !== null}>
                {busy === pack.id ? "…" : "Купить пакет"}
              </button>
            </div>
          ))}

          {/* PRO — рекомендуемый */}
          <div className="pw-tier pw-tier--pro">
            <span className="pw-badge pw-badge--pro">Лучшее</span>
            <p className="pw-tier-name">{PRO_PLAN.label}</p>
            <p className="pw-tier-price">{PRO_PLAN.priceByn}<span className="pw-tier-unit"> BYN/мес</span></p>
            <p className="pw-tier-note">{PRO_PLAN.blurb}</p>
            <button className="pw-tier-cta pw-tier-cta--primary" onClick={buyPro} disabled={busy !== null}>
              {busy === "pro" ? "…" : "Открыть PRO"}
            </button>
          </div>
        </div>

        <p className="pw-foot">
          Оплата картой или через ЕРИП. Возврат — по{" "}
          <Link to="/legal/refund" onClick={onClose}>Политике возврата</Link>.
          {!user && <> Уже есть PRO? <Link to="/login" onClick={onClose}>Войти</Link>.</>}
        </p>
      </div>
    </div>
  );
}
