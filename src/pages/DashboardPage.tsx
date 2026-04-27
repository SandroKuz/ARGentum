import { Link } from "react-router-dom";
import { useSession } from "../hooks/useSession";
import { useAuthGuard } from "../hooks/useAuthGuard";
import { useState, useEffect, useRef } from "react";
import { toast } from "../hooks/useToast";
import { MetaTags } from "../components/MetaTags";
import { emailToSlug } from "../lib/utils";
import { getProducts, getSellerStats, getMyProducts, getSellerTrending, getSellerForecast } from "../lib/api";
import type { SellerStats, SellerProduct, SellerTrendingProduct, SellerForecast } from "../lib/api";
import type { Product } from "../types";

export function DashboardPage() {
  useAuthGuard();
  const { user, logout, quota } = useSession();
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
    // Track unmount so we don't setState on a dead component when slow APIs settle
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

  // Clear "copied" toast timer if the user navigates away mid-toast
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

  const stats = [
    {
      value: sellerStats ? sellerStats.ar_views_total.toLocaleString("ru-RU") : "—",
      label: "AR просмотров",
      sub: sellerStats ? `${sellerStats.ar_views_week_change >= 0 ? "+" : ""}${sellerStats.ar_views_week_change}% за неделю` : "загрузка...",
      color: "#0071e3",
    },
    {
      value: sellerStats ? String(sellerStats.total_products) : "—",
      label: "Продуктов",
      sub: sellerStats ? `${sellerStats.products_with_model} с 3D моделью` : "загрузка...",
      color: "#34c759",
    },
    { value: "—", label: "Конверсия", sub: "скоро", color: "#af52de" },
    { value: "—", label: "BYN продаж", sub: "скоро", color: "#ff9500" },
  ];


  return (
    <div className="page dash-page">
      <MetaTags title="Дашборд — ARdesign" description="Управляйте вашими товарами и просматривайте статистику в личном кабинете продавца" />
      <header className="dash-header">
        <div>
          <p className="dash-greeting">Добрый день,</p>
          <h1 className="dash-name">{user?.email.split("@")[0] ?? "Продавец"}</h1>
        </div>
        <div className="dash-header-actions">
          <Link to="/settings" className="icon-btn" aria-label="Настройки">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.07 4.93a10 10 0 0 1 0 14.14M4.93 4.93a10 10 0 0 0 0 14.14" />
              <path d="M12 2v2M12 20v2M2 12h2M20 12h2" />
            </svg>
          </Link>
          <button className="icon-btn" onClick={logout} aria-label="Выйти">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />
            </svg>
          </button>
        </div>
      </header>

      <main className="dash-body">
        <section className="dash-section">
          <h2 className="dash-section-title">Обзор</h2>
          <div className="dash-stats">
            {stats.map((s, i) => (
              <div key={i} className="dash-stat-card">
                <div className="dash-stat-dot" style={{ background: s.color }} />
                <p className="dash-stat-value">{s.value}</p>
                <p className="dash-stat-label">{s.label}</p>
                <p className="dash-stat-sub">{s.sub}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="dash-section">
          <h2 className="dash-section-title">Быстрые действия</h2>
          <div className="dash-actions">
            <Link to="/add-product" className="dash-action-card dash-action-primary">
              <div className="dash-action-icon">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 5v14M5 12h14" />
                </svg>
              </div>
              <p className="dash-action-label">Добавить продукт</p>
              <p className="dash-action-sub">Фото → 3D за 2 мин</p>
            </Link>
            <Link to="/my-products" className="dash-action-card">
              <div className="dash-action-icon" style={{ background: "rgba(52,199,89,.12)", color: "#34c759" }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="2" width="18" height="20" rx="2" /><path d="M9 22V2" /><circle cx="15" cy="12" r="1" />
                </svg>
              </div>
              <p className="dash-action-label">Мои товары</p>
              <p className="dash-action-sub">Редактировать, скрыть</p>
            </Link>
            <Link to="/analytics" className="dash-action-card">
              <div className="dash-action-icon" style={{ background: "rgba(175,82,222,.12)", color: "#af52de" }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
                </svg>
              </div>
              <p className="dash-action-label">Аналитика</p>
              <p className="dash-action-sub">AR просмотры</p>
            </Link>
            <Link to="/billing" className="dash-action-card">
              <div className="dash-action-icon" style={{ background: "rgba(255,149,0,.12)", color: "#ff9500" }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="1" y="4" width="22" height="16" rx="2" /><line x1="1" y1="10" x2="23" y2="10" />
                </svg>
              </div>
              <p className="dash-action-label">Тариф</p>
              <p className="dash-action-sub">{quota?.plan === "pro" ? "Pro активен" : "Free план"}</p>
            </Link>
            <Link to="/referrals" className="dash-action-card">
              <div className="dash-action-icon" style={{ background: "rgba(0,122,255,.12)", color: "#007aff" }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                  <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                </svg>
              </div>
              <p className="dash-action-label">Рефералы</p>
              <p className="dash-action-sub">AR-ссылки клиентам</p>
            </Link>
            <Link to="/import" className="dash-action-card">
              <div className="dash-action-icon" style={{ background: "rgba(88,86,214,.12)", color: "#5856d6" }}>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" />
                </svg>
              </div>
              <p className="dash-action-label">Импорт</p>
              <p className="dash-action-sub">URL или CSV файл</p>
            </Link>
          </div>
        </section>

        <section className="dash-section">
          <h2 className="dash-section-title">Ссылки для покупателей</h2>
          <p className="dash-section-sub">Отправьте клиенту — он откроет AR бесплатно</p>
          <div className="dash-reflinks">
            {myProducts.length === 0 && (
              <p className="dash-empty">
                Добавьте товары, чтобы создавать реферальные ссылки.{" "}
                <Link to="/add-product">Добавить</Link>
              </p>
            )}
            {myProducts.map(p => {
              const url = `${window.location.origin}/s/${sellerSlug}/${p.id}`;
              return (
                <div key={p.id} className="dash-reflink-row">
                  <div className="dash-reflink-info">
                    <p className="dash-reflink-name">{p.name}</p>
                    <p className="dash-reflink-url">{url}</p>
                  </div>
                  <button
                    className={`dash-reflink-copy ${copiedId === p.id ? "copied" : ""}`}
                    onClick={() => copyRef(p.id)}
                    aria-label="Копировать ссылку"
                  >
                    {copiedId === p.id ? (
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    ) : (
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                      </svg>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {recentProducts.length > 0 && (
          <section className="dash-section">
            <div className="dash-section-header">
              <h2 className="dash-section-title">Топ по AR просмотрам</h2>
              <Link to="/analytics" className="dash-section-link">Все →</Link>
            </div>
            <div className="dash-activity">
              {recentProducts.map((p, i) => (
                <Link key={p.id} to={`/model/${p.id}`} className="dash-activity-row dash-activity-row-link">
                  <div className="dash-activity-rank">{i + 1}</div>
                  {p.thumbnail_url
                    ? <img src={p.thumbnail_url} alt={p.name} className="dash-activity-thumb" />
                    : <div className="dash-activity-thumb dash-activity-thumb-placeholder" />
                  }
                  <div className="dash-activity-info">
                    <p className="dash-activity-name">{p.name}</p>
                    <p className="dash-activity-action">{p.ar_views} AR просмотров</p>
                  </div>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--text-3,#aeaeb2)", flexShrink: 0 }}>
                    <path d="M9 18l6-6-6-6" />
                  </svg>
                </Link>
              ))}
            </div>
          </section>
        )}

        {trendingProducts.length > 0 && (
          <section className="dash-section">
            <div className="dash-section-header">
              <h2 className="dash-section-title">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#ff9500" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ display:"inline",verticalAlign:"-2px",marginRight:6 }}>
              <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z" />
            </svg>
            Растут на этой неделе
          </h2>
              <Link to="/analytics" className="dash-section-link">Аналитика →</Link>
            </div>
            <div className="dash-trending-list">
              {trendingProducts.map(p => (
                <Link key={p.id} to={`/model/${p.id}`} className="dash-trending-row">
                  {p.thumbnail_url
                    ? <img src={p.thumbnail_url} alt={p.name} className="dash-activity-thumb" />
                    : <div className="dash-activity-thumb dash-activity-thumb-placeholder" />
                  }
                  <div className="dash-activity-info">
                    <p className="dash-activity-name">{p.name}</p>
                    <p className="dash-activity-action">{p.views_this_week} просм. за 7 дней</p>
                  </div>
                  <span className={`dash-growth-badge ${p.growth > 0 ? "dash-growth-up" : p.growth < 0 ? "dash-growth-down" : "dash-growth-flat"}`}>
                    {p.growth > 0 ? "+" : ""}{p.growth}%
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {forecast.some(f => f.forecast_views_next_week > 0) && (
          <section className="dash-section">
            <div className="dash-section-header">
              <h2 className="dash-section-title">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#34c759" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ display:"inline",verticalAlign:"-2px",marginRight:6 }}>
              <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" /><polyline points="16 7 22 7 22 13" />
            </svg>
            Прогноз на след. неделю
          </h2>
              <span className="dash-section-link" style={{ color: "#aeaeb2", fontSize: 12 }}>AI · линейная регрессия</span>
            </div>
            <div className="dash-trending-list">
              {forecast.filter(f => f.forecast_views_next_week > 0).map(f => (
                <Link key={f.id} to={`/model/${f.id}`} className="dash-trending-row">
                  {f.thumbnail_url
                    ? <img src={f.thumbnail_url} alt={f.name} className="dash-activity-thumb" />
                    : <div className="dash-activity-thumb dash-activity-thumb-placeholder" />
                  }
                  <div className="dash-activity-info">
                    <p className="dash-activity-name">{f.name}</p>
                    <p className="dash-activity-action">Сейчас: {f.views_this_week} просм./нед.</p>
                  </div>
                  <span className="dash-growth-badge dash-growth-up">
                    ~{f.forecast_views_next_week}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
