import { useState, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useSession } from "../hooks/useSession";
import { useAuthGuard } from "../hooks/useAuthGuard";
import { toast } from "../hooks/useToast";
import { MetaTags } from "../components/MetaTags";
import { apiFetch, getCreditPacks, buyCredits } from "../lib/api";
import type { CreditPack } from "../lib/api";

const PACK_COLORS = ["#0071e3", "#34c759", "#af52de"];

export function BillingPage() {
  useAuthGuard();
  const { quota, user } = useSession();
  const [searchParams] = useSearchParams();
  const [buying, setBuying] = useState<string | null>(null);
  const [packs, setPacks] = useState<CreditPack[]>([]);
  const currentPlan = quota?.plan ?? "free";

  const paySuccess = searchParams.get("success");
  const payError   = searchParams.get("error") === "1";
  const payDemo    = searchParams.get("demo") === "1";
  const creditsN   = searchParams.get("n");

  useEffect(() => {
    getCreditPacks().then(setPacks).catch(() => {});
  }, []);

  const handleBuyPack = async (pack: CreditPack) => {
    setBuying(pack.id);
    try {
      const data = await buyCredits(pack.id, user?.email);
      if (data.demo) {
        toast.info(data.message ?? "Оплата скоро будет доступна", "📧");
      } else {
        window.location.href = data.checkout_url;
      }
    } catch {
      toast.error("Ошибка соединения. Попробуйте позже.");
    } finally {
      setBuying(null);
    }
  };

  const handleUpgradePro = async () => {
    setBuying("pro");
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
      setBuying(null);
    }
  };

  return (
    <div className="page billing-page">
      <MetaTags title="Доступ к сервису — ARdesign" description="Купите AR-просмотры или подключите безлимит для неограниченной AR-примерки мебели" />
      <header className="page-header">
        <Link to="/dashboard" className="back-btn" aria-label="Назад">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <h1 className="page-title">Доступ к сервису</h1>
        <div style={{ width: 44 }} />
      </header>

      <main className="page-body billing-body">
        {/* Banners */}
        {paySuccess === "credits" && creditsN && (
          <div className="billing-banner billing-banner--success">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" /><polyline points="22 4 12 14.01 9 11.01" />
            </svg>
            <span>Оплата прошла! Добавлено {creditsN} AR просмотров.</span>
          </div>
        )}
        {paySuccess === "1" && (
          <div className="billing-banner billing-banner--success">
            <span>Pro план активирован. Безлимитные AR просмотры на 30 дней!</span>
          </div>
        )}
        {payError && (
          <div className="billing-banner billing-banner--error">
            <span>Платёж не был завершён. Попробуйте снова.</span>
          </div>
        )}
        {payDemo && (
          <div className="billing-banner billing-banner--info">
            <span>Тестовый режим. Свяжитесь: <a href="mailto:pay@ardesign.by">pay@ardesign.by</a></span>
          </div>
        )}

        {/* Current usage */}
        <div className="billing-usage-card">
          <div className="billing-usage-row">
            <p className="billing-usage-label">
              {currentPlan === "pro" ? "Pro план активен" : "AR просмотры"}
            </p>
            <p className="billing-usage-count">
              {currentPlan === "pro"
                ? "∞"
                : `${quota?.remaining ?? 0} осталось`}
            </p>
          </div>
          {currentPlan === "free" && quota && (
            <>
              <div className="billing-usage-bar">
                <div
                  className="billing-usage-fill"
                  style={{ width: `${Math.min(100, (quota.used / (quota.limit ?? 3)) * 100)}%` }}
                />
              </div>
              <p className="billing-usage-hint">
                Использовано сегодня: {quota.used} из {quota.limit ?? 3}
              </p>
            </>
          )}
          {quota?.ar_credits != null && quota.ar_credits > 0 && (
            <p className="billing-credits-balance">
              💎 {quota.ar_credits} купленных просмотров в запасе
            </p>
          )}
        </div>

        {/* Credit packs — primary SaaS model */}
        <section className="billing-section">
          <h2 className="billing-section-title">Купить AR-просмотры</h2>
          <p className="billing-section-sub">Платите за доступ, не за подписку. Просмотры не сгорают.</p>
          <div className="billing-packs">
            {packs.map((pack, i) => (
              <div key={pack.id} className="billing-pack-card" style={{ "--pack-color": PACK_COLORS[i % 3] } as React.CSSProperties}>
                <div className="billing-pack-views">{pack.views}</div>
                <div className="billing-pack-unit">AR просмотров</div>
                <div className="billing-pack-name">{pack.label}</div>
                <div className="billing-pack-price">
                  <span className="billing-pack-price-val">{pack.price_byn}</span>
                  <span className="billing-pack-price-cur"> BYN</span>
                </div>
                <p className="billing-pack-per">
                  ≈ {(pack.price_byn / pack.views).toFixed(2)} BYN / просмотр
                </p>
                <button
                  className="billing-pack-btn"
                  style={{ background: PACK_COLORS[i % 3] }}
                  disabled={buying !== null}
                  onClick={() => handleBuyPack(pack)}
                >
                  {buying === pack.id ? "..." : "Купить"}
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Pro plan — unlimited */}
        <section className="billing-section">
          <h2 className="billing-section-title">Безлимит</h2>
          <div className={`billing-plan-card highlight ${currentPlan === "pro" ? "current" : ""}`}>
            <div className="billing-plan-badge">Для продавцов</div>
            <div className="billing-plan-header">
              <p className="billing-plan-name">Pro</p>
              <div className="billing-plan-price-row">
                <span className="billing-plan-price">20 BYN</span>
                <span className="billing-plan-period">/30 дней</span>
              </div>
            </div>
            <p className="billing-plan-desc">Безлимитные AR просмотры + полный доступ к сервису</p>
            <ul className="billing-plan-features">
              {[
                "Безлимитные AR просмотры",
                "Загрузка 3D моделей с AI (Meshy)",
                "Аналитика и статистика",
                "API доступ для интеграции",
                "Скриншоты без водяного знака",
                "Реферальные ссылки для клиентов",
              ].map((f, i) => (
                <li key={i} className="billing-plan-feature">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#0071e3" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                  {f}
                </li>
              ))}
            </ul>
            <button
              className={`billing-plan-btn ${currentPlan === "pro" ? "disabled" : "primary"}`}
              disabled={currentPlan === "pro" || buying !== null}
              onClick={currentPlan !== "pro" ? handleUpgradePro : undefined}
            >
              {currentPlan === "pro" ? "✓ Активен" : buying === "pro" ? "Подключение..." : "Подключить Pro"}
            </button>
          </div>
        </section>

        {/* Scale info */}
        <section className="billing-section">
          <div className="billing-scale-card">
            <p className="billing-scale-title">🌍 Масштабирование</p>
            <p className="billing-scale-body">
              ARdesign работает с мебелью, дверями, светильниками, декором, кухнями, ванными и другими предметами интерьера и экстерьера. Запуск в Беларуси — масштабирование на СНГ и Европу.
            </p>
            <div className="billing-scale-regions">
              {["🇧🇾 Беларусь", "🇷🇺 Россия", "🇺🇦 Украина", "🇵🇱 Польша", "🇩🇪 Германия"].map(r => (
                <span key={r} className="billing-scale-region">{r}</span>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <div className="billing-faq">
          <p className="billing-faq-title">Вопросы</p>
          {[
            { q: "Сгорают ли купленные просмотры?", a: "Нет. Купленные AR-просмотры не имеют срока действия — используйте когда удобно." },
            { q: "Чем отличается от Pro?", a: "Пакеты просмотров — разовая покупка. Pro даёт безлимит на 30 дней + инструменты продавца." },
            { q: "Какие способы оплаты?", a: "Visa, Mastercard, ЕРИП, Apple Pay, Google Pay через BePaid." },
            { q: "Поддерживается B2B?", a: "Да. Свяжитесь с нами для корпоративного доступа: pay@ardesign.by" },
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
