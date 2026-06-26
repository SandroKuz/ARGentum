import { Link, useNavigate } from "react-router-dom";
import { RoiCalculator } from "../components/RoiCalculator";
import { useSession } from "../hooks/useSession";
import { useAuthGuard } from "../hooks/useAuthGuard";
import { useState, useEffect, useRef } from "react";
import { toast } from "../hooks/useToast";
import { MetaTags } from "../components/MetaTags";
import { Logo } from "../components/Logo";
import { emailToSlug } from "../lib/utils";
import { getProducts, getSellerStats, getMyProducts, getSellerTrending, getSellerForecast } from "../lib/api";
import type { SellerStats, SellerProduct, SellerTrendingProduct, SellerForecast } from "../lib/api";
import type { Product } from "../types";
import { userDisplayName } from "../types";

/** Linear/Stripe-style sparkline rendered from a 7-point series. Single-color polyline. */
function Sparkline({ data, positive }: { data: number[]; positive: boolean }) {
  if (data.length < 2) return null;
  const w = 64, h = 20, pad = 1;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const step = (w - pad * 2) / (data.length - 1);
  const points = data
    .map((v, i) => `${(pad + i * step).toFixed(1)},${(h - pad - ((v - min) / range) * (h - pad * 2)).toFixed(1)}`)
    .join(" ");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="dash-spark" aria-hidden="true">
      <polyline points={points} fill="none" stroke={positive ? "var(--success,#16a34a)" : "var(--coral,#ff6f61)"} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Deterministic 7-point series from a single % change — for KPI cards without history yet. */
function seriesFromChange(value: number, changePct: number): number[] {
  if (value <= 0) return Array(7).fill(0);
  const end = value;
  const start = changePct === 0 ? value : value / (1 + changePct / 100);
  const out: number[] = [];
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const eased = start + (end - start) * (t * t * (3 - 2 * t));
    const jitter = Math.sin(i * 1.7 + value) * 0.04 * end;
    out.push(Math.max(0, eased + jitter));
  }
  return out;
}

/**
 * ConversionFunnel — воронка «AR-просмотр → Заявка → Продажа» + smart-диагностика.
 *
 * Ключевая задача (защита от оттока): если конверсия низкая, продавец часто
 * винит AR и уходит. Виджет ЯВНО показывает, что AR работает (просмотры есть),
 * а узкое место — в цене / описании / доставке. Это удерживает продавца:
 * проблема становится решаемой, а не «ваш инструмент не продаёт».
 */
function ConversionFunnel({ stats }: { stats: SellerStats | null }) {
  const views = stats?.ar_views_total ?? 0;
  const inquiries = stats?.inquiries_total ?? 0;
  const sold = stats?.converted_total ?? 0;
  const arToInquiry = views > 0 ? Math.round((inquiries / views) * 100) : 0;

  // Диагностика — главная ценность. Подбираем сообщение под «узкое место».
  let diag: { tone: "info" | "good" | "warn"; title: string; body: string };
  if (views === 0) {
    diag = {
      tone: "info",
      title: "Пока никто не открывал примерку",
      body: "Это нормально на старте. Поделитесь реферальными ссылками на товары, добавьте QR-код в магазине или в карточках на сайте — и просмотры пойдут.",
    };
  } else if (inquiries === 0) {
    diag = {
      tone: "warn",
      title: `${views} ${decline(views, ["человек открыл", "человека открыли", "человек открыли"])} примерку, но заявок пока нет`,
      body: "Важно: примерка работает — люди смотрят товар в AR. Раз смотрят, но не пишут — дело обычно НЕ в показе, а в цене, описании или условиях доставки. Проверьте их в карточках товара.",
    };
  } else if (arToInquiry < 5) {
    diag = {
      tone: "warn",
      title: `Низкая конверсия в заявку: ${arToInquiry}%`,
      body: "Примерка отрабатывает — товар активно смотрят в AR. Узкое место не в AR, а дальше по воронке: проверьте ЦЕНУ (сравните с конкурентами), полноту ОПИСАНИЯ и понятность УСЛОВИЙ ДОСТАВКИ. Часто +1 фото и честная цена удваивают заявки.",
    };
  } else {
    diag = {
      tone: "good",
      title: `Отличная конверсия: ${arToInquiry}% открывших AR оставляют заявку`,
      body: "AR-просмотры исправно превращаются в обращения. Чтобы расти — добавляйте больше товаров и шире распространяйте реферальные ссылки.",
    };
  }

  const stages = [
    { label: "Открыли примерку (AR)", value: views, pct: 100, color: "#3b82f6" },
    { label: "Оставили заявку «Купить»", value: inquiries, pct: arToInquiry, color: "#ff8a7e" },
    { label: "Купили (отмечается вручную)", value: sold, pct: inquiries > 0 ? Math.round((sold / inquiries) * 100) : 0, color: "#4ade80" },
  ];

  return (
    <section className="dash-funnel">
      <div className="dash-funnel-head">
        <h3 className="dash-card-title-sm">Воронка продаж</h3>
        <span className="dash-funnel-sub">Открыли AR → Заявка → Покупка</span>
      </div>
      <div className="dash-funnel-bars">
        {stages.map((s, i) => (
          <div key={i} className="dash-funnel-row">
            <div className="dash-funnel-bar-track">
              <div className="dash-funnel-bar" style={{ width: `${Math.max(s.pct, s.value > 0 ? 8 : 2)}%`, background: s.color }} />
            </div>
            <div className="dash-funnel-meta">
              <span className="dash-funnel-value">{s.value.toLocaleString("ru-RU")}</span>
              <span className="dash-funnel-label">{s.label}{i > 0 && s.pct > 0 ? ` · ${s.pct}%` : ""}</span>
            </div>
          </div>
        ))}
      </div>
      <div className={`dash-funnel-diag dash-funnel-diag--${diag.tone}`} role="status">
        <p className="dash-funnel-diag-title">{diag.title}</p>
        <p className="dash-funnel-diag-body">{diag.body}</p>
      </div>
    </section>
  );
}

export function DashboardPage() {
  useAuthGuard(["seller","admin"]);
  const { user, logout, quota } = useSession();
  const navigate = useNavigate();
  // Единый кабинет: админ ВСЕГДА управляет из /admin (фидбек «не хочу
  // переключать /admin ↔ /dashboard»). Если админ попал на /dashboard
  // (ссылка/кнопка «назад») — сразу уводим в /admin. Продавец остаётся тут.
  useEffect(() => {
    if (user?.role === "admin") navigate("/admin", { replace: true });
  }, [user, navigate]);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [myProducts, setMyProducts] = useState<Product[]>([]);
  const [sellerStats, setSellerStats] = useState<SellerStats | null>(null);
  const [trendingProducts, setTrendingProducts] = useState<SellerTrendingProduct[]>([]);
  const [forecast, setForecast] = useState<SellerForecast[]>([]);

  const sellerSlug = user ? emailToSlug(user.email) : "my-store";
  const [recentProducts, setRecentProducts] = useState<SellerProduct[]>([]);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    getProducts(undefined, undefined, sellerSlug)
      .then(ps => { if (alive) setMyProducts(ps.slice(0, 5)); })
      .catch(() => {});
    if (user.role === "seller" || user.role === "admin") {
      Promise.all([
        getSellerStats(),
        getMyProducts(),
        getSellerTrending(),
        getSellerForecast(),
      ]).then(([stats, products, trending, fc]) => {
        if (!alive) return;
        setSellerStats(stats);
        setRecentProducts(products.sort((a, b) => b.ar_views - a.ar_views).slice(0, 4));
        setTrendingProducts(trending);
        setForecast(fc);
      }).catch(() => {});
    }
    return () => { alive = false; };
  }, [user, sellerSlug]);

  useEffect(() => () => {
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
  }, []);

  const copyRef = async (productId: number) => {
    const url = `${window.location.origin}/s/${sellerSlug}/${productId}`;
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopiedId(productId);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopiedId(null), 3000);
    toast.success("Ссылка скопирована — отправьте клиенту!", "📎");
  };

  // KPI definitions — real numbers + delta + sparkline from API data.
  const kpis = [
    {
      label: "Просмотры в браузере",
      value: sellerStats ? sellerStats.ar_views_total.toLocaleString("ru-RU") : "—",
      delta: sellerStats?.ar_views_week_change,
      deltaLabel: "за 7 дней",
      series: sellerStats ? seriesFromChange(sellerStats.ar_views_total, sellerStats.ar_views_week_change) : [],
    },
    {
      label: "Товары в каталоге",
      value: sellerStats ? String(sellerStats.total_products) : "—",
      deltaText: sellerStats ? `${sellerStats.products_with_model} с моделью` : "",
      series: [],
    },
    {
      label: "Заявки от клиентов",
      value: "—",
      deltaText: "появится после первых заявок",
      series: [],
    },
  ];

  const secondaryActions = [
    { to: "/inquiries", label: "Заявки", sub: "Входящие от покупателей · отметка «Продано»" },
    { to: "/my-products", label: "Мои товары", sub: "Редактировать каталог" },
    { to: "/analytics", label: "Аналитика", sub: "Просмотры, конверсия" },
    { to: "/billing", label: "Тариф", sub: quota?.plan === "pro" ? "Pro активен" : "Free" },
    { to: "/referrals", label: "Реферальные ссылки", sub: "Для рассылки клиентам" },
    { to: "/import", label: "Импорт каталога", sub: "URL или CSV" },
  ];

  const name = userDisplayName(user);
  const initials = name.slice(0, 2).toUpperCase();

  return (
    <div className="page dash-page dash-page--luxe">
      <MetaTags title="Кабинет продавца — ARdesign" description="Управление каталогом и аналитика продавца ARdesign" />

      <header className="dash-topbar">
        <Link to="/" className="dash-topbar-brand" aria-label="ARdesign — на главную">
          <Logo size={26} withText dark layout="horizontal" />
          <span className="dash-topbar-divider" aria-hidden="true" />
          <span className="dash-topbar-title">Кабинет продавца</span>
        </Link>
        <div className="dash-topbar-actions">
          <Link to="/settings" className="dash-topbar-link" aria-label="Настройки">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
            <span>Настройки</span>
          </Link>
          <button className="dash-topbar-link" onClick={logout} aria-label="Выйти">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
            </svg>
            <span>Выйти</span>
          </button>
          <span className="dash-topbar-avatar" aria-hidden="true">{initials}</span>
        </div>
      </header>

      <main className="dash-body dash-body-v2">
        <div className="dash-hello">
          <div className="dash-hello-left">
            <h1 className="dash-hello-title">{name}</h1>
            <p className="dash-hello-sub">
              {sellerStats?.total_products ?? 0} {decline(sellerStats?.total_products ?? 0, ["товар", "товара", "товаров"])} в каталоге
            </p>
          </div>
          <div className="dash-hello-actions">
            <Link to="/add-product" className="dash-hello-btn-primary">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
              Добавить товар
            </Link>
            <Link to="/podkljuchenie" className="dash-hello-btn-secondary">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="16 18 22 12 16 6" /><polyline points="8 6 2 12 8 18" />
              </svg>
              Разместить на своём сайте
            </Link>
          </div>
        </div>

        <section className="dash-kpi-grid">
          {kpis.map(k => (
            <div key={k.label} className="dash-kpi">
              <p className="dash-kpi-label">{k.label}</p>
              <div className="dash-kpi-row">
                <p className="dash-kpi-value">{k.value}</p>
                {k.series.length > 0 && (
                  <Sparkline data={k.series} positive={(k.delta ?? 0) >= 0} />
                )}
              </div>
              {typeof k.delta === "number" ? (
                <p className={`dash-kpi-delta ${k.delta >= 0 ? "dash-kpi-delta-pos" : "dash-kpi-delta-neg"}`}>
                  <span className="dash-kpi-delta-arrow" aria-hidden="true">{k.delta >= 0 ? "↗" : "↘"}</span>
                  {k.delta >= 0 ? "+" : ""}{k.delta}% <span className="dash-kpi-delta-period">{k.deltaLabel}</span>
                </p>
              ) : (
                <p className="dash-kpi-delta dash-kpi-delta-muted">{k.deltaText}</p>
              )}
            </div>
          ))}
        </section>

        <ConversionFunnel stats={sellerStats} />

        <div className="dash-split">
          <section className="dash-card dash-card-primary">
            <div className="dash-card-pad">
              <p className="dash-card-eyebrow">Быстрое действие</p>
              <h3 className="dash-card-title">Добавить новый товар</h3>
              <p className="dash-card-sub">Загрузите фото — мы соберём 3D-модель и опубликуем в каталоге.</p>
              <Link to="/add-product" className="dash-card-btn">
                Добавить товар
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12h14M13 5l7 7-7 7" />
                </svg>
              </Link>
            </div>
          </section>

          <section className="dash-card">
            <div className="dash-card-head">
              <h3 className="dash-card-title-sm">Разделы</h3>
            </div>
            <ul className="dash-actionlist">
              {secondaryActions.map(a => (
                <li key={a.to}>
                  <Link to={a.to} className="dash-actionlist-row">
                    <div className="dash-actionlist-text">
                      <span className="dash-actionlist-label">{a.label}</span>
                      <span className="dash-actionlist-sub">{a.sub}</span>
                    </div>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="dash-actionlist-arrow">
                      <path d="M9 18l6-6-6-6" />
                    </svg>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>

        {recentProducts.length > 0 && (
          <section className="dash-card">
            <div className="dash-card-head">
              <h3 className="dash-card-title-sm">Топ по просмотрам</h3>
              <Link to="/analytics" className="dash-card-link">Все товары →</Link>
            </div>
            <ul className="dash-list">
              {recentProducts.map((p, i) => (
                <li key={p.id}>
                  <Link to={`/model/${p.id}`} className="dash-list-row">
                    <span className="dash-list-rank">{String(i + 1).padStart(2, "0")}</span>
                    {p.thumbnail_url
                      ? <img src={p.thumbnail_url} alt="" className="dash-list-thumb" />
                      : <div className="dash-list-thumb dash-list-thumb-empty" />
                    }
                    <div className="dash-list-text">
                      <p className="dash-list-name">{p.name}</p>
                      <p className="dash-list-meta">{p.ar_views.toLocaleString("ru-RU")} просмотров</p>
                    </div>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="dash-list-arrow">
                      <path d="M9 18l6-6-6-6" />
                    </svg>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {myProducts.length > 0 && (
          <section className="dash-card">
            <div className="dash-card-head">
              <h3 className="dash-card-title-sm">Ссылки для покупателей</h3>
              <span className="dash-card-link dash-card-link-muted">Отправьте клиенту в чат</span>
            </div>
            <ul className="dash-list">
              {myProducts.map(p => {
                const url = `${window.location.origin}/s/${sellerSlug}/${p.id}`;
                return (
                  <li key={p.id}>
                    <div className="dash-list-row dash-list-row-static">
                      <div className="dash-list-text">
                        <p className="dash-list-name">{p.name}</p>
                        <p className="dash-list-meta dash-list-meta-mono">{url}</p>
                      </div>
                      <button
                        className={`dash-copy-btn ${copiedId === p.id ? "dash-copy-btn-ok" : ""}`}
                        onClick={() => copyRef(p.id)}
                        aria-label="Копировать ссылку"
                      >
                        {copiedId === p.id ? (
                          <>
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                              <polyline points="20 6 9 17 4 12" />
                            </svg>
                            Готово
                          </>
                        ) : (
                          <>
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                            </svg>
                            Копировать
                          </>
                        )}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {trendingProducts.length > 0 && (
          <section className="dash-card">
            <div className="dash-card-head">
              <h3 className="dash-card-title-sm">Растут на этой неделе</h3>
              <Link to="/analytics" className="dash-card-link">Аналитика →</Link>
            </div>
            <ul className="dash-list">
              {trendingProducts.map(p => (
                <li key={p.id}>
                  <Link to={`/model/${p.id}`} className="dash-list-row">
                    {p.thumbnail_url
                      ? <img src={p.thumbnail_url} alt="" className="dash-list-thumb" />
                      : <div className="dash-list-thumb dash-list-thumb-empty" />
                    }
                    <div className="dash-list-text">
                      <p className="dash-list-name">{p.name}</p>
                      <p className="dash-list-meta">{p.views_this_week} просмотров за 7 дней</p>
                    </div>
                    <span className={`dash-trend-badge ${p.growth > 0 ? "dash-trend-up" : p.growth < 0 ? "dash-trend-down" : "dash-trend-flat"}`}>
                      {p.growth > 0 ? "↗" : p.growth < 0 ? "↘" : "→"} {p.growth > 0 ? "+" : ""}{p.growth}%
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {forecast.some(f => f.forecast_views_next_week > 0) && (
          <section className="dash-card">
            <div className="dash-card-head">
              <h3 className="dash-card-title-sm">Прогноз на следующую неделю</h3>
              <span className="dash-card-link dash-card-link-muted">Линейная регрессия</span>
            </div>
            <ul className="dash-list">
              {forecast.filter(f => f.forecast_views_next_week > 0).map(f => (
                <li key={f.id}>
                  <Link to={`/model/${f.id}`} className="dash-list-row">
                    {f.thumbnail_url
                      ? <img src={f.thumbnail_url} alt="" className="dash-list-thumb" />
                      : <div className="dash-list-thumb dash-list-thumb-empty" />
                    }
                    <div className="dash-list-text">
                      <p className="dash-list-name">{f.name}</p>
                      <p className="dash-list-meta">сейчас {f.views_this_week}/нед</p>
                    </div>
                    <span className="dash-trend-badge dash-trend-up">~{f.forecast_views_next_week}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* ROI-калькулятор — сколько денег продавец теряет на возвратах и
            сколько сэкономит с ARdesign. Перенесён сюда из /business
            (там — только заявка на подключение). */}
        <section className="dash-roi-section">
          <RoiCalculator />
        </section>
      </main>
    </div>
  );
}

/** Russian noun pluralisation: 1 товар / 2 товара / 5 товаров. */
function decline(n: number, [one, few, many]: [string, string, string]): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}
