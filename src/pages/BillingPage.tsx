import { Link } from "react-router-dom";
import { useSession } from "../hooks/useSession";
import { useAuthGuard } from "../hooks/useAuthGuard";
import { toast } from "../hooks/useToast";
import { MetaTags } from "../components/MetaTags";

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
  const { quota } = useSession();
  const currentPlan = quota?.plan ?? "free";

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
                disabled={plan.key === currentPlan}
                onClick={() => {
                  if (plan.key !== currentPlan)
                    toast.info("Оплата в разработке. Свяжитесь: pay@ardesign.by", "📧");
                }}
              >
                {plan.key === currentPlan ? "✓ Текущий план" : plan.cta}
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
