import { useState, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuthGuard } from "../hooks/useAuthGuard";
import { MetaTags } from "../components/MetaTags";
import { getSellerAnalytics } from "../lib/api";
import type { AnalyticsData } from "../lib/api";

const PERIODS = [
  { key: "7d" as const,  label: "7 дней" },
  { key: "30d" as const, label: "30 дней" },
  { key: "90d" as const, label: "90 дней" },
];

// Inline SVG bar chart
function BarChart({ data }: { data: { label: string; value: number }[] }) {
  const max = Math.max(...data.map(d => d.value), 1);
  return (
    <div className="bar-chart">
      {data.map((d, i) => (
        <div key={i} className="bar-col">
          <div className="bar-track">
            <div className="bar-fill" style={{ height: `${(d.value / max) * 100}%` }} />
          </div>
          <p className="bar-label">{d.label}</p>
        </div>
      ))}
    </div>
  );
}

// Sparkline SVG
function Sparkline({ values, color }: { values: number[]; color: string }) {
  if (values.length < 2) return null;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const range = max - min || 1;
  const w = 120; const h = 40;
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * w;
    const y = h - ((v - min) / range) * (h - 4) - 2;
    return `${x},${y}`;
  });
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ overflow: "visible" }}>
      <polyline points={pts.join(" ")} fill="none" stroke={color}
        strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

// Format date to short day label
function dayLabel(dateStr: string, totalDays: number): string {
  const d = new Date(dateStr);
  if (totalDays <= 7) return d.toLocaleDateString("ru-RU", { weekday: "short" }).slice(0, 2);
  if (totalDays <= 30) return `${d.getDate()}/${d.getMonth() + 1}`;
  return d.toLocaleDateString("ru-RU", { month: "short" });
}

export function AnalyticsPage() {
  useAuthGuard(["seller","admin"]);
  const [params] = useSearchParams();
  const backTo = params.get("from") === "admin" ? "/admin" : "/dashboard";
  const [period, setPeriod] = useState<"7d" | "30d" | "90d">("7d");
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    getSellerAnalytics(period)
      .then(d => { setData(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, [period]);

  // Build bar chart data from daily rows, sampling for readability
  const barData = (() => {
    if (!data?.daily.length) return [];
    const rows = data.daily;
    // For 90d, sample ~12 points; for 30d ~10; for 7d all
    const step = data.days >= 90 ? Math.ceil(rows.length / 12) :
                 data.days >= 30 ? Math.ceil(rows.length / 10) : 1;
    const sampled = rows.filter((_, i) => i % step === 0);
    return sampled.map(r => ({ label: dayLabel(r.day, data.days), value: r.views }));
  })();

  const trendStr = data
    ? `${data.trend >= 0 ? "↑" : "↓"} ${Math.abs(data.trend)}%`
    : "—";
  const trendPositive = (data?.trend ?? 0) >= 0;

  return (
    <div className="page analytics-page analytics-page--luxe">
      <MetaTags title="Аналитика — ARdesign" description="Статистика AR просмотров ваших товаров" />
      <header className="page-header">
        <Link to={backTo} className="back-btn" aria-label="Назад">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <h1 className="page-title">Аналитика</h1>
        <div style={{ width: 44 }} />
      </header>

      <main className="page-body analytics-body">
        {/* Period selector */}
        <div className="period-tabs">
          {PERIODS.map(p => (
            <button key={p.key}
              className={`period-tab ${p.key === period ? "active" : ""}`}
              onClick={() => setPeriod(p.key)}
            >{p.label}</button>
          ))}
        </div>

        {loading && <div className="loading-spinner" style={{ margin: "40px auto" }} />}

        {/* Premium empty-state — admin или новый продавец без AR-просмотров.
            Раньше была чёрная пустая страница (юзер: «пустая страница»). */}
        {!loading && (!data || data.total === 0) && (
          <div className="an-empty-hero">
            <div className="an-empty-icon" aria-hidden>
              <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 3v18h18" /><path d="M18 9l-5 5-3-3-4 4" />
              </svg>
            </div>
            <h2 className="an-empty-h">Данных пока нет</h2>
            <p className="an-empty-p">
              Здесь появятся графики AR-просмотров, конверсия в заявки и топ-товары.
              Поделитесь рефералкой или QR-кодом — покупатели начнут заходить, и аналитика оживёт.
            </p>
            <Link to="/referrals" className="an-empty-cta">Создать реферальную ссылку →</Link>
          </div>
        )}

        {!loading && data && data.total > 0 && (
          <>
            {/* Hero KPI grid — 3 stats on desktop */}
            <div className="an-kpi-grid">
              <div className="an-kpi-card">
                <p className="an-kpi-value">{data.total.toLocaleString("ru-RU")}</p>
                <p className="an-kpi-label">AR просмотров</p>
                <div className={`an-trend ${trendPositive ? "positive" : "negative"}`}>{trendStr}</div>
              </div>
              <div className="an-kpi-card">
                <p className="an-kpi-value">{data.by_product.length}</p>
                <p className="an-kpi-label">Активных товаров</p>
                <div className="an-trend positive">с AR</div>
              </div>
              <div className="an-kpi-card an-kpi-card--wide">
                <p className="an-kpi-label an-kpi-label--top">Тренд за период</p>
                <Sparkline values={data.daily.map(d => d.views)} color="#ff8a7e" />
                <p className="an-kpi-trend-label">{data.days} дней</p>
              </div>
            </div>

            {/* AR Views bar chart */}
            <div className="an-card">
              <div className="an-card-header">
                <div>
                  <p className="an-card-title">AR просмотры</p>
                  <p className="an-card-sub">За {data.days} дней</p>
                </div>
              </div>
              {barData.length > 0
                ? <BarChart data={barData} />
                : <p className="an-empty">Нет данных за период</p>
              }
            </div>

            {/* Top products */}
            <div className="an-card">
              <p className="an-card-title" style={{ marginBottom: 16 }}>Топ товаров</p>
              {data.by_product.length === 0 && (
                <p className="an-empty">Нет AR просмотров за период</p>
              )}
              {data.by_product.map((p, i) => (
                <div key={p.id} className="an-product-row">
                  <div className="an-product-rank">{i + 1}</div>
                  {p.thumbnail_url && (
                    <img src={p.thumbnail_url} alt={p.name} className="an-product-thumb" />
                  )}
                  <div className="an-product-info">
                    <p className="an-product-name">{p.name}</p>
                    <p className="an-product-sub">{p.views} AR просмотров</p>
                  </div>
                  <Link to={`/model/${p.id}`} className="an-product-link">→</Link>
                </div>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
