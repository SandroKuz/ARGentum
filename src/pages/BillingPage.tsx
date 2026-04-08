import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useSession } from "../hooks/useSession";
import { useAuthGuard } from "../hooks/useAuthGuard";
import { toast } from "../hooks/useToast";
import { MetaTags } from "../components/MetaTags";
import { apiFetch } from "../lib/api";

const PLANS = [
  {
    key: "free",
    name: "Free",
    price: "0",
    period: "навсегда",
    description: "Для покупателей и знакомства с платформой",
    features: [
      "5 AR просмотров в день",
      "Все модели из каталога",
      "Скриншоты с водяным знаком",
    ],
    cta: "Текущий план",
    highlight: false,
  },
  {
    key: "pro",
    name: "Pro",
    price: "20",
    period: "в месяц",
    description: "Для продавцов и активных покупателей",
    features: [
      "Безлимитные AR просмотры",
      "Загрузка 3D моделей с AI",
      "Аналитика и конверсии",
      "API доступ",
      "Скриншоты без водяного знака",
      "Приоритетная поддержка",
    ],
    cta: "Подключить Pro",
    highlight: true,
  },
];

export function BillingPage() {
  useAuthGuard();
  const { quota, user } = useSession();
  const [searchParams] = useSearchParams();
  const [paying, setPaying] = useState(false);
  const currentPlan = quota?.plan ?? "free";

  // Handle BePaid return
  const paySuccess = searchParams.get("success") === "1";
  const payError   = searchParams.get("error") === "1";
  const payDemo    = searchParams.get("demo") === "1";

  const handleUpgrade = async () => {
    setPaying(true);
    try {
      const data = await apiFetch<{ checkout_url: string; demo?: boolean; message?: string }>(
        "/api/payments/create",
        { method: "POST", body: JSON.stringify({ email: user?.email }) },
      );
      if (data.demo) {
        toast.info(data.message ?? "Оплата скоро будет доступна", "📧");
      } else {
        window.location.href = data.checkout_url;
      }
    } catch {
      toast.error("Ошибка соединения. Попробуйте позже.");
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="page billing-page">
      <MetaTags title="Тарифы — ARdesign.by" description="Выберите план для неограниченного доступа к AR-примерке дверей" />
      <header className="page-header">
        <Link to="/dashboard" className="back-btn" aria-label="Назад">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <h1 className="page-title">Тарифы</h1>
        <div style={{ width: 44 }} />
      </header>

      <main className="page-body billing-body">
        {/* Payment result banners */}
        {paySuccess && (
          <div className="billing-banner billing-banner--success">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" />
            </svg>
            <span>Оплата прошла успешно! Pro план активирован.</span>
          </div>
        )}
        {payError && (
          <div className="billing-banner billing-banner--error">
            <span>Платёж не был завершён. Попробуйте снова.</span>
          </div>
        )}
        {payDemo && (
          <div className="billing-banner billing-banner--info">
            <span>Оплата в тестовом режиме. Свяжитесь: <a href="mailto:pay@ardesign.by">pay@ardesign.by</a></span>
          </div>
        )}
        {/* Current usage */}
        {currentPlan === "free" && quota && (
          <div className="billing-usage-card">
            <div className="billing-usage-row">
              <p className="billing-usage-label">Использовано сегодня</p>
              <p className="billing-usage-count">
                {quota.used} / {quota.limit ?? "∞"}
              </p>
            </div>
            <div className="billing-usage-bar">
              <div
                className="billing-usage-fill"
                style={{ width: `${Math.min(100, ((quota.used) / (quota.limit ?? 5)) * 100)}%` }}
              />
            </div>
            <p className="billing-usage-hint">
              Осталось {quota.remaining ?? 0} AR просмотров
            </p>
          </div>
        )}

        {/* Plans */}
        <div className="billing-plans">
          {PLANS.map(plan => (
            <div
              key={plan.key}
              className={`billing-plan-card ${plan.highlight ? "highlight" : ""} ${plan.key === currentPlan ? "current" : ""}`}
            >
              {plan.highlight && (
                <div className="billing-plan-badge">Рекомендуем</div>
              )}
              <div className="billing-plan-header">
                <p className="billing-plan-name">{plan.name}</p>
                <div className="billing-plan-price-row">
                  <span className="billing-plan-price">{plan.price} BYN</span>
                  <span className="billing-plan-period">/{plan.period}</span>
                </div>
              </div>
              <p className="billing-plan-desc">{plan.description}</p>
              <ul className="billing-plan-features">
                {plan.features.map((f, i) => (
                  <li key={i} className="billing-plan-feature">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={plan.highlight ? "#0071e3" : "#34c759"} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                    {f}
                  </li>
                ))}
              </ul>
              <button
                className={`billing-plan-btn ${plan.key === currentPlan ? "disabled" : plan.highlight ? "primary" : "secondary"}`}
                disabled={plan.key === currentPlan || paying}
                onClick={plan.key === "pro" && plan.key !== currentPlan ? handleUpgrade : undefined}
              >
                {plan.key === currentPlan
                  ? "✓ Текущий план"
                  : plan.key === "pro" && paying
                  ? "Подключение..."
                  : plan.cta}
              </button>
            </div>
          ))}
        </div>

        {/* FAQ */}
        <div className="billing-faq">
          <p className="billing-faq-title">Вопросы</p>
          {[
            { q: "Можно отменить подписку?", a: "Да, в любой момент. Доступ сохраняется до конца периода." },
            { q: "Какие способы оплаты?", a: "Visa, Mastercard, ERIP, Apple Pay, Google Pay." },
            { q: "Что значит AI генерация?", a: "Мы используем Meshy AI для создания 3D модели из одного фото вашей двери." },
          ].map((item, i) => (
            <div key={i} className="billing-faq-item">
              <p className="billing-faq-q">{item.q}</p>
              <p className="billing-faq-a">{item.a}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
