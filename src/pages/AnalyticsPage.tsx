import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuthGuard } from "../hooks/useAuthGuard";
import { MetaTags } from "../components/MetaTags";

const PERIODS = ["7д", "30д", "90д", "Год"] as const;
type Period = typeof PERIODS[number];

// Different data slices per period
const PERIOD_DATA: Record<Period, { views: number[]; conv: { label: string; value: number }[]; hero: { views: string; conv: string; trend: string; convTrend: string } }> = {
  "7д": {
    views: [42, 58, 73, 51, 89, 104, 97],
    conv: [
      { label: "Пн", value: 3.1 }, { label: "Вт", value: 2.8 }, { label: "Ср", value: 4.2 },
      { label: "Чт", value: 3.7 }, { label: "Пт", value: 5.1 }, { label: "Сб", value: 6.4 }, { label: "Вс", value: 4.9 },
    ],
    hero: { views: "514", conv: "4.2%", trend: "↑ 18%", convTrend: "↑ 0.4 пп" },
  },
  "30д": {
    views: [310, 280, 420, 390, 510, 640, 590, 480, 550, 620, 700, 680, 720, 690, 760, 810, 780, 830, 870, 900, 860, 910, 960, 1020, 980, 1050, 1100, 1080, 1150, 1240],
    conv: [
      { label: "Нед 1", value: 2.9 }, { label: "Нед 2", value: 3.4 }, { label: "Нед 3", value: 3.8 }, { label: "Нед 4", value: 4.5 },
    ],
    hero: { views: "1 240", conv: "3.7%", trend: "↑ 34%", convTrend: "↑ 0.8 пп" },
  },
  "90д": {
    views: [820, 910, 980, 1050, 1120, 1240, 1310, 1180, 1350, 1420, 1560, 1680],
    conv: [
      { label: "Янв", value: 2.4 }, { label: "Фев", value: 3.1 }, { label: "Мар", value: 4.1 },
    ],
    hero: { views: "14 620", conv: "3.2%", trend: "↑ 62%", convTrend: "↑ 1.2 пп" },
  },
  "Год": {
    views: [980, 1100, 1250, 1400, 1600, 1780, 1920, 2100, 2300, 2500, 2800, 3100],
    conv: [
      { label: "Q1", value: 2.1 }, { label: "Q2", value: 3.0 }, { label: "Q3", value: 3.8 }, { label: "Q4", value: 4.6 },
    ],
    hero: { views: "22 830", conv: "3.9%", trend: "↑ 118%", convTrend: "↑ 1.8 пп" },
  },
};

// Sparkline component using inline SVG
function Sparkline({ values, color }: { values: number[]; color: string }) {
  const max = Math.max(...values);
  const min = Math.min(...values);
  const range = max - min || 1;
  const w = 120;
  const h = 40;
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * w;
    const y = h - ((v - min) / range) * (h - 4) - 2;
    return `${x},${y}`;
  });
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ overflow: "visible" }}>
      <polyline
        points={pts.join(" ")}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

// Bar chart for AR views
function BarChart({ data }: { data: { label: string; value: number }[] }) {
  const max = Math.max(...data.map(d => d.value));
  return (
    <div className="bar-chart">
      {data.map((d, i) => (
        <div key={i} className="bar-col">
          <div className="bar-track">
            <div
              className="bar-fill"
              style={{ height: `${(d.value / max) * 100}%` }}
            />
          </div>
          <p className="bar-label">{d.label}</p>
        </div>
      ))}
    </div>
  );
}

export function AnalyticsPage() {
  useAuthGuard();
  const [period, setPeriod] = useState<Period>("7д");
  const data = PERIOD_DATA[period];
  const weeklyViews = data.views;
  const conversionData = data.conv;
  const topProducts = [
    { name: "Porta Prima 101 Венге", views: 234, conversion: "4.2%", trend: "+12%" },
    { name: "Casaporte T4 Белая", views: 187, conversion: "3.8%", trend: "+8%" },
    { name: "Torex Delta Антик", views: 156, conversion: "5.1%", trend: "+21%" },
    { name: "Profildoors X1 Дуб", views: 132, conversion: "2.9%", trend: "-3%" },
  ];

  return (
    <div className="page analytics-page">
      <MetaTags title="Аналитика — ARdesign.by" description="Статистика просмотров и конверсий ваших AR-моделей дверей" />
      <header className="page-header">
        <Link to="/dashboard" className="back-btn" aria-label="Назад">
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
            <button key={p} className={`period-tab ${p === period ? "active" : ""}`} onClick={() => setPeriod(p)}>{p}</button>
          ))}
        </div>

        {/* Hero stats */}
        <div className="an-hero-stats">
          <div className="an-hero-stat">
            <p className="an-hero-value">{data.hero.views}</p>
            <p className="an-hero-label">AR просмотров</p>
            <div className="an-trend positive">{data.hero.trend}</div>
          </div>
          <div className="an-hero-divider" />
          <div className="an-hero-stat">
            <p className="an-hero-value">{data.hero.conv}</p>
            <p className="an-hero-label">Конверсия</p>
            <div className="an-trend positive">{data.hero.convTrend}</div>
          </div>
        </div>

        {/* AR Views chart */}
        <div className="an-card">
          <div className="an-card-header">
            <div>
              <p className="an-card-title">AR просмотры</p>
              <p className="an-card-sub">За последние 7 дней</p>
            </div>
            <Sparkline values={weeklyViews} color="#0071e3" />
          </div>
          <BarChart data={weeklyViews.map((v, i) => ({
            label: ["Пн","Вт","Ср","Чт","Пт","Сб","Вс"][i],
            value: v,
          }))} />
        </div>

        {/* Conversion chart */}
        <div className="an-card">
          <div className="an-card-header">
            <div>
              <p className="an-card-title">Конверсия</p>
              <p className="an-card-sub">AR просмотр → интерес</p>
            </div>
            <Sparkline values={conversionData.map(d => d.value)} color="#34c759" />
          </div>
          <BarChart data={conversionData} />
        </div>

        {/* Top products */}
        <div className="an-card">
          <p className="an-card-title" style={{ marginBottom: 12 }}>Топ продуктов</p>
          {topProducts.map((p, i) => (
            <div key={i} className="an-product-row">
              <div className="an-product-rank">{i + 1}</div>
              <div className="an-product-info">
                <p className="an-product-name">{p.name}</p>
                <p className="an-product-sub">{p.views} просмотров · {p.conversion} конверсия</p>
              </div>
              <span className={`an-product-trend ${p.trend.startsWith("+") ? "positive" : "negative"}`}>
                {p.trend}
              </span>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
