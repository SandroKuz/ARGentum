import { useState, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useSession } from "../hooks/useSession";
import { useAuthGuard } from "../hooks/useAuthGuard";
import { toast } from "../hooks/useToast";
import { MetaTags } from "../components/MetaTags";
import { apiFetch, getCreditPacks, buyCredits, requestExtension } from "../lib/api";
import type { CreditPack } from "../lib/api";

/**
 * BillingPage v2 — premium pricing (Stripe Atlas + Apple Card vibe).
 * Hero — большая display-цифра текущего остатка просмотров. Pricing-таблица
 * 1×3: пакеты + Pro side-by-side, с явным «выбор хитов» badge. Coral как
 * primary CTA (не голубой). Apple-style soft white cards + thin shadows.
 */
export function BillingPage() {
  // Тариф доступен и покупателю, и продавцу — без role-гейта (раньше
  // покупатель кликал «Хочу больше примерок» и его мгновенно редиректило на /).
  useAuthGuard();
  const { quota, user } = useSession();
  const [searchParams] = useSearchParams();
  const [buying, setBuying] = useState<string | null>(null);
  const [packs, setPacks] = useState<CreditPack[]>([]);
  const [extendBusy, setExtendBusy] = useState(false);
  const [extendSent, setExtendSent] = useState(false);
  const currentPlan = quota?.plan ?? "free";

  // plan_ends_at приходит в quota (если есть). Форматируем для подписи.
  const planEndsLabel = quota?.plan_ends_at
    ? new Date(quota.plan_ends_at).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" })
    : null;

  const onExtend = async () => {
    setExtendBusy(true);
    try {
      await requestExtension();
      setExtendSent(true);
      toast.success("Запрос отправлен — мы продлим после проверки оплаты");
    } catch {
      toast.error("Не удалось отправить запрос");
    } finally {
      setExtendBusy(false);
    }
  };

  const paySuccess = searchParams.get("success");
  const payError   = searchParams.get("error") === "1";
  const payDemo    = searchParams.get("demo") === "1";
  const creditsN   = searchParams.get("n");

  useEffect(() => { getCreditPacks().then(setPacks).catch(() => {}); }, []);

  const handleBuyPack = async (pack: CreditPack) => {
    setBuying(pack.id);
    try {
      const data = await buyCredits(pack.id, user?.email);
      if (data.demo) toast.info(data.message ?? "Оплата скоро будет доступна", "📧");
      else window.location.href = data.checkout_url;
    } catch { toast.error("Ошибка соединения. Попробуйте позже."); }
    finally { setBuying(null); }
  };

  const handleUpgradePro = async () => {
    setBuying("pro");
    try {
      const data = await apiFetch<{ checkout_url: string; demo?: boolean; message?: string }>(
        "/api/payments/create",
        { method: "POST", body: JSON.stringify({ email: user?.email }) },
      );
      if (data.demo) toast.info(data.message ?? "Оплата скоро будет доступна", "📧");
      else window.location.href = data.checkout_url;
    } catch { toast.error("Ошибка соединения. Попробуйте позже."); }
    finally { setBuying(null); }
  };

  const remaining = quota?.remaining ?? 0;
  const limit = quota?.limit ?? 3;
  const used = quota?.used ?? 0;
  const credits = quota?.ar_credits ?? 0;

  return (
    <div className="page billing-page seller-bright">
      <MetaTags title="Тарифы — ARdesign" description="Купите AR-просмотры или подключите безлимитный Pro" />
      <header className="page-header">
        <Link to="/dashboard" className="back-btn" aria-label="Назад">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <h1 className="page-title">Тарифы</h1>
        <div style={{ width: 44 }} />
      </header>

      <main className="page-body bil-body">
        {/* Продление подписки продавца (для seller/admin). Полу-ручной
            процесс: жмём → founder получает кнопку в Telegram → одобряет.
            BePaid-автосписание подключим позже (опт-ин). */}
        {(user?.role === "seller" || user?.role === "admin") && (
          <div className="bil-extend">
            <div className="bil-extend-info">
              <p className="bil-extend-title">Подписка продавца</p>
              <p className="bil-extend-sub">
                {planEndsLabel ? `Активна до ${planEndsLabel}` : "Продлите доступ к публикации товаров и AR"}
              </p>
            </div>
            <button className="bil-extend-btn" onClick={onExtend} disabled={extendBusy}>
              {extendBusy ? "Отправляю…" : extendSent ? "✓ Запрос отправлен" : "Продлить на 30 дней"}
            </button>
          </div>
        )}

        {/* Banners */}
        {paySuccess === "credits" && creditsN && (
          <div className="bil-banner bil-banner--ok">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
            Оплата прошла! Добавлено {creditsN} AR&nbsp;просмотров.
          </div>
        )}
        {paySuccess === "1" && (
          <div className="bil-banner bil-banner--ok">Pro активирован на&nbsp;30&nbsp;дней.</div>
        )}
        {payError && (
          <div className="bil-banner bil-banner--err">Платёж не был завершён. Попробуйте снова.</div>
        )}
        {payDemo && (
          <div className="bil-banner bil-banner--info">
            Тестовый режим. Свяжитесь: <a href="mailto:admin@ardesign.by">admin@ardesign.by</a>
          </div>
        )}

        {/* HERO — display цифра текущего остатка, как Apple Card balance */}
        <section className="bil-hero">
          <p className="bil-eyebrow">Ваш текущий доступ</p>
          {currentPlan === "pro" ? (
            <>
              <h2 className="bil-hero-num bil-hero-num--pro">∞</h2>
              <p className="bil-hero-label">Pro активен — безлимитные просмотры</p>
            </>
          ) : (
            <>
              <h2 className="bil-hero-num">{remaining + credits}</h2>
              <p className="bil-hero-label">
                {decline(remaining + credits, ["просмотр", "просмотра", "просмотров"])} в&nbsp;запасе
              </p>
              <div className="bil-hero-meta">
                <span className="bil-hero-meta-pill">Сегодня: {used} из {limit}</span>
                {credits > 0 && <span className="bil-hero-meta-pill bil-hero-meta-pill--coral">+{credits} куплено</span>}
              </div>
              <div className="bil-hero-bar">
                <div className="bil-hero-bar-fill" style={{ width: `${Math.min(100, (used / limit) * 100)}%` }} />
              </div>
            </>
          )}
        </section>

        {/* PRICING TABLE — packs + Pro side-by-side */}
        <section className="bil-pricing">
          <header className="bil-pricing-head">
            <p className="bil-eyebrow">Тарифы</p>
            <h3 className="bil-section-title">Выберите план</h3>
            <p className="bil-section-sub">Платите за&nbsp;то, что используете. Без скрытых платежей.</p>
          </header>

          <div className="bil-grid">
            {packs.map((pack, i) => {
              const isBest = i === 1; // средний пакет — best-value
              return (
                <article key={pack.id} className={`bil-card ${isBest ? "bil-card--best" : ""}`}>
                  {isBest && <span className="bil-card-badge">Популярный</span>}
                  <header className="bil-card-head">
                    <p className="bil-card-name">{pack.label}</p>
                  </header>
                  <div className="bil-card-price">
                    <span className="bil-card-amount">{pack.price_byn}</span>
                    <span className="bil-card-cur">BYN</span>
                    <span className="bil-card-once">разово</span>
                  </div>
                  <p className="bil-card-views">
                    <strong>{pack.views}</strong> {decline(pack.views, ["AR-просмотр", "AR-просмотра", "AR-просмотров"])}
                  </p>
                  <p className="bil-card-per">
                    ≈ {(pack.price_byn / pack.views).toFixed(2)} BYN за&nbsp;просмотр
                  </p>
                  <ul className="bil-card-feats">
                    <li>Просмотры не&nbsp;сгорают</li>
                    <li>Все категории каталога</li>
                    <li>Apple Pay · Google Pay · ЕРИП</li>
                  </ul>
                  <button
                    className={`bil-card-cta ${isBest ? "bil-card-cta--coral" : ""}`}
                    disabled={buying !== null}
                    onClick={() => handleBuyPack(pack)}
                  >
                    {buying === pack.id ? "Открываем оплату…" : "Купить"}
                  </button>
                </article>
              );
            })}

            {/* Pro — выделенная карточка с тёмным премиум-фоном */}
            <article className={`bil-card bil-card--pro ${currentPlan === "pro" ? "bil-card--current" : ""}`}>
              <span className="bil-card-badge bil-card-badge--pro">Для&nbsp;продавцов</span>
              <header className="bil-card-head">
                <p className="bil-card-name">Pro</p>
              </header>
              <div className="bil-card-price">
                <span className="bil-card-amount">20</span>
                <span className="bil-card-cur">BYN</span>
                <span className="bil-card-once">/&nbsp;30&nbsp;дней</span>
              </div>
              <p className="bil-card-views"><strong>∞</strong>&nbsp; безлимитные просмотры</p>
              <p className="bil-card-per">всё включено</p>
              <ul className="bil-card-feats bil-card-feats--dark">
                <li>Безлимитные AR-просмотры</li>
                <li>Загрузка 3D-моделей с&nbsp;AI</li>
                <li>Аналитика и&nbsp;воронка конверсии</li>
                <li>Реферальные ссылки</li>
                <li>Скриншоты без&nbsp;водяного знака</li>
                <li>API-доступ для&nbsp;интеграции</li>
              </ul>
              <button
                className={`bil-card-cta bil-card-cta--pro ${currentPlan === "pro" ? "bil-card-cta--done" : ""}`}
                disabled={currentPlan === "pro" || buying !== null}
                onClick={currentPlan !== "pro" ? handleUpgradePro : undefined}
              >
                {currentPlan === "pro" ? "✓ Активен" : buying === "pro" ? "Подключение…" : "Подключить Pro"}
              </button>
            </article>
          </div>
        </section>

        {/* FAQ — Apple Support card style */}
        <section className="bil-faq">
          <h3 className="bil-section-title">Частые вопросы</h3>
          {[
            { q: "Сгорают ли купленные просмотры?", a: "Нет. Купленные AR-просмотры не имеют срока действия — используйте когда удобно." },
            { q: "Чем отличается от Pro?", a: "Пакеты просмотров — разовая покупка. Pro даёт безлимит на 30 дней + инструменты продавца (аналитика, рефералки, API)." },
            { q: "Какие способы оплаты?", a: "Visa, Mastercard, ЕРИП, Apple Pay, Google Pay — через BePaid (резидент РБ, оплата в BYN)." },
            { q: "Поддерживается B2B?", a: "Да, корпоративный доступ для магазинов — напишите admin@ardesign.by." },
          ].map((item, i) => (
            <details key={i} className="bil-faq-item">
              <summary className="bil-faq-q">
                {item.q}
                <svg className="bil-faq-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </summary>
              <p className="bil-faq-a">{item.a}</p>
            </details>
          ))}
        </section>
      </main>
    </div>
  );
}

function decline(n: number, forms: [string, string, string]): string {
  const mod10 = n % 10, mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 14) return forms[2];
  if (mod10 === 1) return forms[0];
  if (mod10 >= 2 && mod10 <= 4) return forms[1];
  return forms[2];
}
